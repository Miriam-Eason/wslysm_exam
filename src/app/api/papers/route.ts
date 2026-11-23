// 标准试卷列表（我的 + 已收藏 + 系部共享）与新建
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createPaperSchema } from "@/lib/validations/paper";
import {
  canReadBank,
  getTeacherContext,
  resolveOrCreateSubject,
  subjectColorForName,
} from "@/lib/teacher-access";

export async function GET() {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const [ownRows, savedRows, sharedRows, deptSubjects] = await Promise.all([
    prisma.paper.findMany({
      where: { createdBy: teacher.id, deletedAt: null },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: { id: true, name: true, color: true } },
        teacher: { select: { name: true } },
        questions: { select: { score: true } },
        _count: { select: { exams: true } },
      },
    }),
    prisma.teacherSavedPaper.findMany({
      where: {
        teacherId: teacher.id,
        paper: {
          deletedAt: null,
          visibility: "DEPARTMENT",
          ...(teacher.departmentId ? { departmentId: teacher.departmentId } : {}),
          createdBy: { not: teacher.id },
        },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        paper: {
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            questions: { select: { score: true } },
            _count: { select: { exams: true } },
          },
        },
      },
    }),
    teacher.departmentId
      ? prisma.paper.findMany({
          where: {
            deletedAt: null,
            departmentId: teacher.departmentId,
            visibility: "DEPARTMENT",
            createdBy: { not: teacher.id },
          },
          orderBy: [{ updatedAt: "desc" }],
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            questions: { select: { score: true } },
            _count: { select: { exams: true } },
          },
        })
      : Promise.resolve([]),
    teacher.departmentId
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve([]),
  ]);

  const savedIdSet = new Set(savedRows.map((s) => s.paperId));

  const formatPaper = (
    p: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ) => {
    const totalScore = Math.round(p.questions.reduce((sum, q) => sum + q.score, 0) * 100) / 100;
    const subjectName = p.subjectRef?.name ?? null;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      subjectId: p.subjectId,
      subject: subjectName,
      subjectColor: p.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      visibility: p.visibility,
      isPinned,
      isSaved: origin === "saved" || savedIdSet.has(p.id),
      origin,
      ownerId: p.createdBy,
      ownerName: p.teacher.name,
      copiedFromId: p.copiedFromId,
      copiedFromTeacherName: p.copiedFromTeacherName,
      questionCount: p.questions.length,
      totalScore,
      publishedCount: p._count.exams,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  };

  return ok({
    ownPapers: ownRows.map((p) => formatPaper(p, "own", p.isPinned)),
    savedPapers: savedRows.map((s) => formatPaper(s.paper, "saved", s.isPinned)),
    sharedPapers: sharedRows.map((p) => formatPaper(p, "shared", false)),
    subjects: deptSubjects.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color ?? subjectColorForName(s.name),
    })),
  });
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = createPaperSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { name, description, subjectId, subjectName, visibility, questions, blueprint } = parsed.data;

  const questionIds = [...new Set(questions.map((q) => q.questionId))];
  const dbQuestions = await prisma.question.findMany({
    where: { id: { in: questionIds } },
    include: {
      bank: {
        select: { id: true, name: true, createdBy: true, departmentId: true, visibility: true },
      },
    },
  });

  const qById = new Map(dbQuestions.map((q) => [q.id, q]));
  for (const item of questions) {
    const q = qById.get(item.questionId);
    if (!q) return fail("NOT_FOUND", `题目 ${item.questionId} 不存在`);
    if (!canReadBank(teacher, q.bank)) {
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
    );
  } catch (e) {
    if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
      return fail("NOT_FOUND", "所选科目不存在");
    }
    if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
      return fail("FORBIDDEN", "不能使用其他系部的科目");
    }
    throw e;
  }

  const created = await prisma.$transaction(async (tx) => {
    const paper = await tx.paper.create({
      data: {
        name,
        description: description || null,
        departmentId: teacher.departmentId,
        subjectId: resolvedSubject.subjectId,
        createdBy: teacher.id,
        visibility,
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
