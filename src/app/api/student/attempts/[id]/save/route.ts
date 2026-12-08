// PATCH /api/student/attempts/:id/save — 草稿增量保存（PRD §11 S9）
// upsert AnswerItem（仅 chosen，不判分）+ 更新 elapsedSec/lastSavedAt
import type { NextRequest } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  buildOptionShuffleMapping,
  mapChoiceKeysToCanonical,
} from "@/lib/exam-shuffle";
import { isExamClosed } from "@/lib/exam-lifecycle";

const saveSchema = z.object({
  answers: z.array(
    z.object({
      examQuestionId: z.number().int().positive(),
      chosen: z.unknown(),
    }),
  ),
  elapsedSec: z.number().int().min(0),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;
  const attemptId = Number((await params).id);
  if (!attemptId) return fail("VALIDATION", "无效的作答 ID");

  const body = await req.json().catch(() => null);
  const parsed = saveSchema.safeParse(body);
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }
  const { answers, elapsedSec } = parsed.data;

  // 校验 attempt 归属 + 状态 + 考试运行状态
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
    return fail("CONFLICT", "作答已提交", {
      reason: "ATTEMPT_ALREADY_SUBMITTED",
      attemptId: attempt.id,
    });
  }
  if (attempt.exam.deletedAt !== null) {
    return fail("FORBIDDEN", "该考试已下架", { reason: "EXAM_DELETED" });
  }
  if (isExamClosed(attempt.exam, new Date())) {
    return fail(
      "FORBIDDEN",
      attempt.exam.closedAt ? "当前考试已结束，作答进度已保留" : "该考试已截止",
      { reason: "EXAM_CLOSED" },
    );
  }

  if (!answers.length) {
    await prisma.attempt.update({
      where: { id: attemptId },
      data: { elapsedSec, lastSavedAt: new Date() },
    });
    return ok({ saved: 0, elapsedSec });
  }

  const qIds = answers.map((a) => a.examQuestionId);
  let normalizedAnswers = answers;

  if (attempt.exam.shuffleOptions) {
    const examQuestions = await prisma.examQuestion.findMany({
      where: { examId: attempt.examId, id: { in: qIds } },
      select: { id: true, type: true, options: true },
    });
    const eqMap = new Map(examQuestions.map((eq) => [eq.id, eq]));
    normalizedAnswers = answers.flatMap((a) => {
      const eq = eqMap.get(a.examQuestionId);
      if (!eq) return [];
      const mapping = buildOptionShuffleMapping(eq.options, eq.id, attemptId, true);
      return [
        {
          examQuestionId: a.examQuestionId,
          chosen: mapChoiceKeysToCanonical(eq.type, a.chosen, mapping.displayToCanonical),
        },
      ];
    });
  }

  // 按 examQuestionId 去重（同一题多次改动以最后一条为准）
  const dedupedByQId = new Map<number, { examQuestionId: number; chosen: unknown }>();
  for (const item of normalizedAnswers) {
    dedupedByQId.set(item.examQuestionId, item);
  }
  const uniqueAnswers = Array.from(dedupedByQId.values());

  // 查出已有 AnswerItem（若历史存在并发重复行，保留 id 最大的最新行）
  const targetQIds = uniqueAnswers.map((a) => a.examQuestionId);
  const existing = targetQIds.length
    ? await prisma.answerItem.findMany({
        where: { attemptId, examQuestionId: { in: targetQIds } },
        select: { id: true, examQuestionId: true },
      })
    : [];
  const existingMap = new Map<number, number>();
  for (const e of existing) {
    const prev = existingMap.get(e.examQuestionId);
    if (prev === undefined || e.id > prev) {
      existingMap.set(e.examQuestionId, e.id);
    }
  }

  const toCreate: Array<{
    attemptId: number;
    examQuestionId: number;
    chosen: Prisma.InputJsonValue;
    isCorrect: boolean;
    scoreGot: number;
  }> = [];
  const toUpdate: Array<{ id: number; chosen: Prisma.InputJsonValue }> = [];

  for (const a of uniqueAnswers) {
    const chosenJson = (a.chosen ?? Prisma.JsonNull) as Prisma.InputJsonValue;
    const existingId = existingMap.get(a.examQuestionId);
    if (existingId !== undefined) {
      toUpdate.push({ id: existingId, chosen: chosenJson });
    } else {
      toCreate.push({
        attemptId,
        examQuestionId: a.examQuestionId,
        chosen: chosenJson,
        isCorrect: false,
        scoreGot: 0,
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    if (toCreate.length > 0) {
      await tx.answerItem.createMany({ data: toCreate });
    }
    for (const item of toUpdate) {
      await tx.answerItem.update({
        where: { id: item.id },
        data: { chosen: item.chosen },
      });
    }
    await tx.attempt.update({
      where: { id: attemptId },
      data: { elapsedSec, lastSavedAt: new Date() },
    });
  });

  return ok({ saved: uniqueAnswers.length, elapsedSec });
}
