// 复制考试：直接克隆原 ExamQuestion 快照生成新考试并派发给指定班级
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { copyExamSchema } from "@/lib/validations/exam";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const examId = Number((await params).id);
  if (!Number.isInteger(examId) || examId <= 0) return fail("VALIDATION", "无效的考试 ID");

  const source = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId },
    include: { examQuestions: { orderBy: { order: "asc" } } },
  });
  if (!source) return fail("NOT_FOUND", "考试不存在或无权访问");
  if (source.examQuestions.length === 0) return fail("VALIDATION", "原考试没有题目，无法复制");

  const body = await req.json().catch(() => null);
  const parsed = copyExamSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const uniqueClassIds = [...new Set(parsed.data.classIds)];
  const teachingClasses = await prisma.classTeacher.findMany({
    where: { teacherId: g.userId, classId: { in: uniqueClassIds } },
  });
  if (teachingClasses.length !== uniqueClassIds.length) {
    return fail("FORBIDDEN", "包含无授课权限的班级");
  }

  const allowRepeat = parsed.data.allowRepeat ?? source.allowRepeat;
  const repeatLimit = allowRepeat
    ? (parsed.data.repeatLimit !== undefined ? parsed.data.repeatLimit : source.repeatLimit)
    : null;

  const created = await prisma.$transaction(async (tx) => {
    const nextExam = await tx.exam.create({
      data: {
        name: parsed.data.name,
        type: source.type,
        subjectId: source.subjectId,
        paperId: source.paperId,
        allowRepeat,
        repeatLimit,
        deadline:
          parsed.data.deadline !== undefined
            ? parsed.data.deadline
              ? new Date(parsed.data.deadline)
              : null
            : source.deadline,
        timeLimitSec:
          parsed.data.timeLimitSec !== undefined ? parsed.data.timeLimitSec : source.timeLimitSec,
        shuffleQuestions: source.shuffleQuestions,
        shuffleOptions: source.shuffleOptions,
        createdBy: g.userId,
        blueprint:
          source.blueprint !== null ? (source.blueprint as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });

    await tx.examQuestion.createMany({
      data: source.examQuestions.map((q) => ({
        examId: nextExam.id,
        sourceId: q.sourceId,
        sourceBankId: q.sourceBankId,
        sourceBankName: q.sourceBankName,
        order: q.order,
        score: q.score,
        type: q.type,
        stem: q.stem,
        options: q.options !== null ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
        answer: q.answer as Prisma.InputJsonValue,
        analysis: q.analysis,
      })),
    });

    await tx.examClass.createMany({
      data: uniqueClassIds.map((classId) => ({ examId: nextExam.id, classId })),
    });

    return nextExam;
  });

  return ok({ id: created.id, name: created.name }, { status: 201 });
}
