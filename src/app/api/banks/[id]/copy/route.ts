// 复制共享题库为个人可编辑副本（事务深拷贝全部题目，allowSelfPractice 默认关闭）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { canReadRole, getBankAccessRole, getTeacherContext } from "@/lib/teacher-access";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const bankId = Number((await params).id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权复制该题库");

  const source = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      teacher: { select: { name: true } },
      subjectRef: { select: { id: true, name: true } },
      questions: { orderBy: { id: "asc" } },
    },
  });
  if (!source) return fail("NOT_FOUND", "题库不存在");

  const subjectName = source.subjectRef?.name ?? source.subject ?? null;
  const sameDepartment = source.departmentId === teacher.departmentId;

  const copied = await prisma.$transaction(async (tx) => {
    const newBank = await tx.questionBank.create({
      data: {
        name: `${source.name}（副本）`.slice(0, 80),
        description: source.description,
        subject: subjectName,
        subjectId: sameDepartment ? source.subjectId : null,
        departmentId: teacher.departmentId,
        createdBy: teacher.id,
        allowSelfPractice: false,
        copiedFromId: source.id,
        copiedFromTeacherName: source.teacher.name,
      },
    });

    if (source.questions.length > 0) {
      await tx.question.createMany({
        data: source.questions.map((q) => ({
          bankId: newBank.id,
          type: q.type,
          stem: q.stem,
          options: q.options !== null ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
          answer: q.answer as Prisma.InputJsonValue,
          difficulty: q.difficulty,
          analysis: q.analysis,
          textbook: q.textbook,
          unit: q.unit,
          chapterId: sameDepartment ? q.chapterId : null,
          knowledgePoint: q.knowledgePoint,
          tags: q.tags,
          score: q.score,
          externalId: q.externalId,
          contentHash: q.contentHash,
          importBatchId: q.importBatchId ? `copy-${q.importBatchId}` : null,
        })),
      });
    }

    return newBank;
  });

  return ok(
    {
      id: copied.id,
      name: copied.name,
      questionCount: source.questions.length,
    },
    { status: 201 },
  );
}
