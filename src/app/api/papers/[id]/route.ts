// 标准试卷详情 / 编辑编排（归属者与管理者）/ 删除（仅归属者）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updatePaperSchema } from "@/lib/validations/paper";
import {
  canChangeResourceSubject,
  canReadRole,
  canWriteRole,
  getPaperAccessRole,
  getTeacherContext,
  normalizeSubjectName,
  resolveOrCreateSubject,
  resolveResourceAccessRole,
} from "@/lib/teacher-access";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const paperId = parseId((await params).id);
  if (!paperId) return fail("VALIDATION", "无效的试卷 ID");

  const access = await getPaperAccessRole(prisma, teacher, paperId);
  if (!access) return fail("NOT_FOUND", "试卷不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权查看该试卷");

  const [paper, saved] = await Promise.all([
    prisma.paper.findUnique({
      where: { id: paperId },
      include: {
        teacher: { select: { name: true, department: { select: { name: true } } } },
        subjectRef: { select: { id: true, name: true, color: true } },
        questions: { orderBy: { order: "asc" } },
        members: {
          orderBy: [{ role: "asc" }, { createdAt: "asc" }],
          select: {
            teacherId: true,
            role: true,
            teacher: { select: { name: true, department: { select: { name: true } } } },
          },
        },
        departmentShares: {
          orderBy: { createdAt: "asc" },
          select: { department: { select: { name: true } } },
        },
        _count: { select: { exams: true } },
      },
    }),
    prisma.teacherSavedPaper.findUnique({
      where: { teacherId_paperId: { teacherId: teacher.id, paperId } },
    }),
  ]);
  if (!paper || paper.deletedAt) return fail("NOT_FOUND", "试卷不存在");

  const totalScore =
    Math.round(paper.questions.reduce((sum, q) => sum + q.score, 0) * 100) / 100;

  return ok({
    id: paper.id,
    name: paper.name,
    description: paper.description,
    subjectId: paper.subjectId,
    subject: paper.subjectRef?.name ?? null,
    isPinned: paper.createdBy === teacher.id ? paper.isPinned : Boolean(saved?.isPinned),
    isOwner: paper.createdBy === teacher.id,
    accessRole: access.role,
    canWrite: canWriteRole(access.role),
    canChangeSubject: canChangeResourceSubject(teacher, paper, access.role),
    isSaved: Boolean(saved),
    ownerName: paper.teacher.name,
    ownerDepartmentName: paper.teacher.department?.name ?? null,
    membersPreview: paper.members.map((m) => ({
      teacherId: m.teacherId,
      name: m.teacher.name,
      departmentName: m.teacher.department?.name ?? null,
      role: m.role,
    })),
    departmentShareNames: paper.departmentShares.map((d) => d.department.name),
    copiedFromId: paper.copiedFromId,
    copiedFromTeacherName: paper.copiedFromTeacherName,
    blueprint: paper.blueprint,
    publishedCount: paper._count.exams,
    totalScore,
    questions: paper.questions.map((q) => ({
      id: q.id,
      sourceId: q.sourceId,
      sourceBankId: q.sourceBankId,
      sourceBankName: q.sourceBankName,
      order: q.order,
      score: q.score,
      type: q.type,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      analysis: q.analysis,
    })),
    createdAt: paper.createdAt,
    updatedAt: paper.updatedAt,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const paperId = parseId((await params).id);
  if (!paperId) return fail("VALIDATION", "无效的试卷 ID");

  const access = await getPaperAccessRole(prisma, teacher, paperId);
  if (!access) return fail("NOT_FOUND", "试卷不存在");
  if (!canWriteRole(access.role)) return fail("FORBIDDEN", "仅归属者或管理者可编辑该试卷");

  const existing = await prisma.paper.findUnique({
    where: { id: paperId },
    include: {
      subjectRef: { select: { name: true } },
      questions: true,
    },
  });
  if (!existing || existing.deletedAt) return fail("NOT_FOUND", "试卷不存在");

  const body = await req.json().catch(() => null);
  const parsed = updatePaperSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const existingSubjectName = existing.subjectRef?.name ?? null;
  const inputSubjectName = normalizeSubjectName(parsed.data.subjectName);
  const isSubjectChanging =
    (parsed.data.subjectId !== undefined && parsed.data.subjectId !== existing.subjectId) ||
    (parsed.data.subjectName !== undefined &&
      inputSubjectName !== normalizeSubjectName(existingSubjectName));

  let subjectUpdate: { subjectId?: number | null } = {};
  if (isSubjectChanging) {
    if (!canChangeResourceSubject(teacher, existing, access.role)) {
      return fail("FORBIDDEN", "外系部管理者不可修改试卷所属科目");
    }
    try {
      const resolved = await resolveOrCreateSubject(
        existing.departmentId ?? teacher.departmentId,
        teacher.id,
        parsed.data.subjectId,
        parsed.data.subjectName,
        { allowAccessibleCrossDepartment: access.role === "OWNER" },
      );
      subjectUpdate = { subjectId: resolved.subjectId };
    } catch (e) {
      if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
        return fail("NOT_FOUND", "所选科目不存在");
      }
      if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
        return fail("FORBIDDEN", "不能使用无访问权限的跨系部科目");
      }
      throw e;
    }
  }

  // 若更新了题目编排，校验既有 PaperQuestion 与新追加/替换的 Question 权限
  const existingPqById = new Map(existing.questions.map((pq) => [pq.id, pq]));
  const newQuestionIds = (parsed.data.questions ?? [])
    .filter((item) => item.id === undefined && item.questionId !== undefined)
    .map((item) => item.questionId!);

  const newDbQuestions = newQuestionIds.length
    ? await prisma.question.findMany({
        where: { id: { in: [...new Set(newQuestionIds)] } },
        include: {
          bank: {
            select: {
              id: true,
              name: true,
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
      })
    : [];
  const newQById = new Map(newDbQuestions.map((q) => [q.id, q]));

  if (parsed.data.questions) {
    for (const item of parsed.data.questions) {
      if (item.id !== undefined) {
        if (!existingPqById.has(item.id)) {
          return fail("VALIDATION", `试卷中不存在题目项 ${item.id}`);
        }
      } else if (item.questionId !== undefined) {
        const q = newQById.get(item.questionId);
        if (!q) return fail("NOT_FOUND", `题目 ${item.questionId} 不存在`);
        const bankRole = resolveResourceAccessRole(teacher, {
          createdBy: q.bank.createdBy,
          departmentId: q.bank.departmentId,
          members: q.bank.members,
          departmentShares: Array.isArray(q.bank.departmentShares) ? q.bank.departmentShares : [],
        });
        if (!canReadRole(bankRole)) {
          return fail("FORBIDDEN", `无权引用题库「${q.bank.name}」的题目`);
        }
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.paper.update({
      where: { id: paperId },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description || null,
        }),
        ...subjectUpdate,
      },
    });

    if (parsed.data.questions) {
      const rebuilt = parsed.data.questions.map((item, idx) => {
        if (item.id !== undefined) {
          const old = existingPqById.get(item.id)!;
          return {
            paperId,
            sourceId: old.sourceId,
            sourceBankId: old.sourceBankId,
            sourceBankName: old.sourceBankName,
            order: idx + 1,
            score: item.score,
            type: old.type,
            stem: old.stem,
            options: old.options !== null ? (old.options as Prisma.InputJsonValue) : Prisma.DbNull,
            answer: old.answer as Prisma.InputJsonValue,
            analysis: old.analysis,
          };
        }
        const q = newQById.get(item.questionId!)!;
        return {
          paperId,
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
      });

      await tx.paperQuestion.deleteMany({ where: { paperId } });
      await tx.paperQuestion.createMany({ data: rebuilt });
    }
  });

  const freshQuestions = parsed.data.questions
    ? await prisma.paperQuestion.findMany({
        where: { paperId },
        orderBy: { order: "asc" },
        select: {
          id: true,
          sourceId: true,
          sourceBankId: true,
          sourceBankName: true,
          order: true,
          score: true,
          type: true,
          stem: true,
          analysis: true,
        },
      })
    : undefined;

  return ok({
    id: paperId,
    ...(freshQuestions !== undefined ? { questions: freshQuestions } : {}),
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const paperId = parseId((await params).id);
  if (!paperId) return fail("VALIDATION", "无效的试卷 ID");

  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: { _count: { select: { exams: true } } },
  });
  if (!paper || paper.deletedAt) return fail("NOT_FOUND", "试卷不存在");
  if (paper.createdBy !== g.userId) return fail("FORBIDDEN", "仅归属者可删除该试卷");

  if (paper._count.exams > 0) {
    await prisma.$transaction([
      prisma.paper.update({ where: { id: paperId }, data: { deletedAt: new Date() } }),
      prisma.paperMember.deleteMany({ where: { paperId } }),
      prisma.paperDepartmentShare.deleteMany({ where: { paperId } }),
      prisma.teacherSavedPaper.deleteMany({ where: { paperId } }),
    ]);
    return ok({ id: paperId, softDeleted: true });
  }

  await prisma.paper.delete({ where: { id: paperId } });
  return ok({ id: paperId, deleted: true });
}
