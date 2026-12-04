// 复制共享或个人试卷为新标准试卷副本
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { canReadRole, getPaperAccessRole, getTeacherContext } from "@/lib/teacher-access";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const paperId = Number((await params).id);
  if (!Number.isInteger(paperId) || paperId <= 0) return fail("VALIDATION", "无效的试卷 ID");

  const access = await getPaperAccessRole(prisma, teacher, paperId);
  if (!access) return fail("NOT_FOUND", "试卷不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权复制该试卷");

  const source = await prisma.paper.findUnique({
    where: { id: paperId },
    include: {
      teacher: { select: { name: true } },
      questions: { orderBy: { order: "asc" } },
    },
  });
  if (!source || source.deletedAt) return fail("NOT_FOUND", "试卷不存在");

  const copied = await prisma.$transaction(async (tx) => {
    const newPaper = await tx.paper.create({
      data: {
        name: `${source.name}（副本）`.slice(0, 100),
        description: source.description,
        departmentId: teacher.departmentId,
        subjectId: source.departmentId === teacher.departmentId ? source.subjectId : null,
        createdBy: teacher.id,
        blueprint:
          source.blueprint !== null ? (source.blueprint as Prisma.InputJsonValue) : Prisma.DbNull,
        copiedFromId: source.id,
        copiedFromTeacherName: source.teacher.name,
      },
    });

    if (source.questions.length > 0) {
      await tx.paperQuestion.createMany({
        data: source.questions.map((q) => ({
          paperId: newPaper.id,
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
    }

    return newPaper;
  });

  return ok({ id: copied.id, name: copied.name }, { status: 201 });
}
