// 标准试卷列表（我的 + 已收藏 + 共享）与新建（默认私有）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createPaperSchema } from "@/lib/validations/paper";
import {
  canReadRole,
  getTeacherContext,
  resolveOrCreateSubject,
  resolveResourceAccessRole,
} from "@/lib/teacher-access";
import { loadTeacherPapersData } from "@/lib/teacher-resources";

export async function GET() {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const data = await loadTeacherPapersData(teacher);
  return ok(data);
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = createPaperSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { name, description, subjectId, subjectName, questions, blueprint } = parsed.data;

  const questionIds = [...new Set(questions.map((q) => q.questionId))];
  const dbQuestions = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    include: {
      bank: {
        select: {
          id: true,
          name: true,
          subjectId: true,
          createdBy: true,
          departmentId: true,
          members: {
            where: { teacherId: teacher.id },
            select: { teacherId: true, role: true },
          },
          departmentShares:
            teacher.departmentId !== null
              ? {
                  where: { departmentId: teacher.departmentId },
                  select: { departmentId: true },
                }
              : false,
        },
      },
    },
  });

  const qById = new Map(dbQuestions.map((q) => [q.id, q]));
  for (const item of questions) {
    const q = qById.get(item.questionId);
    if (!q) return fail("NOT_FOUND", `题目 ${item.questionId} 不存在`);
    const role = resolveResourceAccessRole(teacher, {
      createdBy: q.bank.createdBy,
      departmentId: q.bank.departmentId,
      members: q.bank.members,
      departmentShares: Array.isArray(q.bank.departmentShares) ? q.bank.departmentShares : [],
    });
    if (!canReadRole(role)) {
      return fail("FORBIDDEN", `无权引用题库「${q.bank.name}」的题目`);
    }
  }

  let resolvedSubject = { subjectId: null as number | null, subjectName: null as string | null };
  try {
    resolvedSubject = await resolveOrCreateSubject(
      teacher.departmentId,
      teacher.id,
      subjectId,
      subjectName,
      { allowAccessibleCrossDepartment: true },
    );
  } catch (e) {
    if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
      return fail("NOT_FOUND", "所选科目不存在");
    }
    if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
      return fail("FORBIDDEN", "不能使用无访问权限的跨系部科目");
    }
    throw e;
  }

  let effectiveSubjectId = resolvedSubject.subjectId;
  if (effectiveSubjectId === null) {
    const seenBankIds = new Set<number>();
    const counts = new Map<number, number>();
    for (const item of questions) {
      const bank = qById.get(item.questionId)!.bank;
      if (seenBankIds.has(bank.id)) continue;
      seenBankIds.add(bank.id);
      if (bank.subjectId !== null) {
        counts.set(bank.subjectId, (counts.get(bank.subjectId) ?? 0) + 1);
      }
    }
    let bestId: number | null = null;
    let bestCount = -1;
    for (const [sid, cnt] of counts.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        bestId = sid;
      }
    }
    effectiveSubjectId = bestId;
  }

  const created = await prisma.$transaction(async (tx) => {
    const paper = await tx.paper.create({
      data: {
        name,
        description: description || null,
        departmentId: teacher.departmentId,
        subjectId: effectiveSubjectId,
        createdBy: teacher.id,
        blueprint: blueprint ? (blueprint as Prisma.InputJsonValue) : Prisma.DbNull,
      },
    });

    await tx.paperQuestion.createMany({
      data: questions.map((item, idx) => {
        const q = qById.get(item.questionId)!;
        return {
          paperId: paper.id,
          sourceId: q.id,
          sourceBankId: q.bank.id,
          sourceBankName: q.bank.name.slice(0, 191),
          order: idx + 1,
          score: item.score,
          type: q.type,
          stem: q.stem,
          options: q.options !== null ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
          answer: q.answer as Prisma.InputJsonValue,
          analysis: q.analysis ?? null,
        };
      }),
    });

    return paper;
  });

  return ok({ id: created.id, name: created.name }, { status: 201 });
}
