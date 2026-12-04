// POST /api/student/attempts/:id/submit — 提交判分（PRD §11 S9）
// 逐题调 grading → 写 isCorrect/scoreGot → 汇总 Attempt.score/status=SUBMITTED
// → upsert WrongQuestion → 返回总分
import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  buildOptionShuffleMapping,
  mapChoiceKeysToCanonical,
} from "@/lib/exam-shuffle";
import {
  gradeAndSubmitAttemptInTx,
  isExamClosedForSubmit,
} from "@/lib/exam-lifecycle";
import type { QuestionType } from "@prisma/client";

const submitSchema = z.object({
  answers: z.array(
    z.object({
      examQuestionId: z.number().int().positive(),
      chosen: z.unknown(),
    }),
  ),
  elapsedSec: z.number().int().min(0),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;
  const attemptId = Number((await params).id);
  if (!attemptId) return fail("VALIDATION", "无效的作答 ID");

  const body = await req.json().catch(() => null);
  const parsed = submitSchema.safeParse(body);
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }
  const { answers, elapsedSec } = parsed.data;

  // 1. 校验 attempt 归属 + 状态 + 考试运行状态
  const attempt = await prisma.attempt.findFirst({
    where: { id: attemptId, studentId },
    select: {
      id: true,
      examId: true,
      status: true,
      exam: {
        select: {
          deletedAt: true,
          closedAt: true,
          deadline: true,
          shuffleOptions: true,
        },
      },
    },
  });
  if (!attempt) return fail("NOT_FOUND", "作答不存在");
  if (attempt.status === "SUBMITTED") {
    return fail("CONFLICT", "该作答已提交", {
      reason: "ATTEMPT_ALREADY_SUBMITTED",
      attemptId: attempt.id,
    });
  }
  if (attempt.exam.deletedAt !== null) {
    return fail("FORBIDDEN", "该考试已下架", { reason: "EXAM_DELETED" });
  }
  if (isExamClosedForSubmit(attempt.exam, new Date())) {
    return fail(
      "FORBIDDEN",
      attempt.exam.closedAt ? "当前考试已结束，暂不可交卷" : "该考试已截止，无法交卷",
      { reason: "EXAM_CLOSED" },
    );
  }

  // 2. 获取试卷所有题目（含 answer，仅服务端使用）
  const examQuestions = await prisma.examQuestion.findMany({
    where: { examId: attempt.examId },
    select: {
      id: true,
      type: true,
      options: true,
      answer: true,
      score: true,
    },
  });

  // 3. 构建 answers map（含未作答的空；随机选项时将展示 key 还原为原题规范 key）
  const rawAnswersMap = new Map(
    answers.map((a) => [a.examQuestionId, a.chosen]),
  );
  const answersMap = new Map<number, unknown>();
  for (const q of examQuestions) {
    if (!rawAnswersMap.has(q.id)) continue;
    const rawChosen = rawAnswersMap.get(q.id);
    if (attempt.exam.shuffleOptions && rawChosen != null) {
      const mapping = buildOptionShuffleMapping(q.options, q.id, attemptId, true);
      answersMap.set(
        q.id,
        mapChoiceKeysToCanonical(q.type, rawChosen, mapping.displayToCanonical),
      );
    } else {
      answersMap.set(q.id, rawChosen);
    }
  }

  // 4. 原子抢占判分并提交
  const submittedAt = new Date();
  const result = await prisma.$transaction((tx) =>
    gradeAndSubmitAttemptInTx(tx, {
      attemptId,
      studentId,
      examQuestions: examQuestions.map((q) => ({
        id: q.id,
        type: q.type as QuestionType,
        answer: q.answer,
        score: q.score,
      })),
      answersMap,
      elapsedSec,
      submittedAt,
    }),
  );

  if (!result.submitted) {
    return fail("CONFLICT", "该作答已提交", {
      reason: "ATTEMPT_ALREADY_SUBMITTED",
      attemptId,
    });
  }

  const maxScore = examQuestions.reduce((s, q) => s + q.score, 0);

  return ok({
    score: result.totalScore,
    maxScore,
    correctCount: result.correctCount,
    totalCount: result.totalCount,
  });
}
