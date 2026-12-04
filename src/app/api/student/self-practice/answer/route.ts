// POST /api/student/self-practice/answer — 自主刷题单题提交：服务端判分、写 StudentQuestionProgress（不混入 WrongQuestion）、返回答案与解析
import type { NextRequest } from "next/server";
import { z } from "zod";
import type { QuestionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { gradeQuestion } from "@/lib/grading";
import { canStudentPracticeBank } from "@/lib/student-practice";

const answerSchema = z.object({
  questionId: z.number().int().positive(),
  chosen: z.array(z.string()).min(1, "请先完成作答"),
  durationSec: z.number().finite().min(0).max(3600).optional(),
});

export async function POST(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const body = await req.json().catch(() => null);
  const parsed = answerSchema.safeParse(body);
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }

  const { questionId, chosen } = parsed.data;
  const durationSec = Math.min(300, Math.max(0, Math.round(parsed.data.durationSec ?? 0)));
  if (!chosen.some((s) => s.trim().length > 0)) {
    return fail("VALIDATION", "请先完成作答后再提交");
  }

  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      bankId: true,
      type: true,
      answer: true,
      analysis: true,
      bank: { select: { subjectId: true } },
    },
  });
  if (!question) {
    return fail("NOT_FOUND", "题目不存在");
  }

  const allowed = await canStudentPracticeBank(studentId, question.bankId);
  if (!allowed) {
    return fail("FORBIDDEN", "该题库未开放自主刷题或无权访问");
  }

  const isCorrect = gradeQuestion(
    question.type as QuestionType,
    question.answer,
    chosen,
  );
  const now = new Date();

  const [progress] = await prisma.$transaction([
    prisma.studentQuestionProgress.upsert({
      where: { studentId_questionId: { studentId, questionId } },
      create: {
        studentId,
        questionId,
        subjectId: question.bank.subjectId,
        attemptCount: 1,
        correctCount: isCorrect ? 1 : 0,
        lastChosen: chosen,
        lastResult: isCorrect,
        isMastered: isCorrect,
        lastPracticedAt: now,
      },
      update: {
        subjectId: question.bank.subjectId,
        attemptCount: { increment: 1 },
        ...(isCorrect ? { correctCount: { increment: 1 } } : {}),
        lastChosen: chosen,
        lastResult: isCorrect,
        isMastered: isCorrect,
        lastPracticedAt: now,
      },
      select: {
        questionId: true,
        attemptCount: true,
        correctCount: true,
        lastResult: true,
        isMastered: true,
        isFlagged: true,
        lastPracticedAt: true,
      },
    }),
    prisma.selfPracticeLog.create({
      data: {
        studentId,
        questionId,
        bankId: question.bankId,
        subjectId: question.bank.subjectId,
        isCorrect,
        durationSec,
        createdAt: now,
      },
    }),
  ]);

  return ok({
    questionId,
    isCorrect,
    answer: question.answer,
    analysis: question.analysis,
    progress: {
      ...progress,
      lastPracticedAt: progress.lastPracticedAt
        ? progress.lastPracticedAt.toISOString()
        : null,
    },
  });
}
