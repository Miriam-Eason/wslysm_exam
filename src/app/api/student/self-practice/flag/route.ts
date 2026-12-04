// PATCH /api/student/self-practice/flag — 自主刷题标记/取消标记待回顾题目
import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { canStudentPracticeBank } from "@/lib/student-practice";

const flagSchema = z.object({
  questionId: z.number().int().positive(),
  isFlagged: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const body = await req.json().catch(() => null);
  const parsed = flagSchema.safeParse(body);
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }

  const { questionId, isFlagged: desiredFlag } = parsed.data;
  const question = await prisma.question.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      bankId: true,
      bank: { select: { subjectId: true } },
    },
  });
  if (!question) {
    return fail("NOT_FOUND", "题目不存在");
  }

  const allowed = await canStudentPracticeBank(studentId, question.bankId);
  if (!allowed) {
    return fail("FORBIDDEN", "无权操作该题库题目");
  }

  const existing = await prisma.studentQuestionProgress.findUnique({
    where: { studentId_questionId: { studentId, questionId } },
    select: { isFlagged: true },
  });

  const nextFlag = desiredFlag !== undefined ? desiredFlag : !(existing?.isFlagged ?? false);

  const updated = await prisma.studentQuestionProgress.upsert({
    where: { studentId_questionId: { studentId, questionId } },
    create: {
      studentId,
      questionId,
      subjectId: question.bank.subjectId,
      isFlagged: nextFlag,
    },
    update: {
      isFlagged: nextFlag,
      subjectId: question.bank.subjectId,
    },
    select: {
      questionId: true,
      isFlagged: true,
      isMastered: true,
      lastResult: true,
      attemptCount: true,
      correctCount: true,
    },
  });

  return ok(updated);
}
