// 题库列表（我的 + 已收藏 + 系部共享轻量摘要）与新建题库
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createBankSchema } from "@/lib/validations/bank";
import {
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
    prisma.questionBank.findMany({
      where: { createdBy: teacher.id },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: { id: true, name: true, color: true } },
        teacher: { select: { name: true } },
        _count: { select: { questions: true } },
      },
    }),
    prisma.teacherSavedBank.findMany({
      where: {
        teacherId: teacher.id,
        bank: {
          visibility: "DEPARTMENT",
          ...(teacher.departmentId ? { departmentId: teacher.departmentId } : {}),
          createdBy: { not: teacher.id },
        },
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        bank: {
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            _count: { select: { questions: true } },
          },
        },
      },
    }),
    teacher.departmentId
      ? prisma.questionBank.findMany({
          where: {
            departmentId: teacher.departmentId,
            visibility: "DEPARTMENT",
            createdBy: { not: teacher.id },
          },
          orderBy: [{ updatedAt: "desc" }],
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            _count: { select: { questions: true } },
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

  const savedIdSet = new Set(savedRows.map((s) => s.bankId));

  const formatBank = (
    b: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ) => {
    const subjectName = b.subjectRef?.name ?? b.subject ?? null;
    return {
      id: b.id,
      name: b.name,
      description: b.description,
      subjectId: b.subjectId,
      subject: subjectName,
      subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      visibility: b.visibility,
      allowSelfPractice: b.allowSelfPractice,
      isPinned,
      isSaved: origin === "saved" || savedIdSet.has(b.id),
      origin,
      ownerId: b.createdBy,
      ownerName: b.teacher.name,
      copiedFromId: b.copiedFromId,
      copiedFromTeacherName: b.copiedFromTeacherName,
      questionCount: b._count.questions,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  };

  return ok({
    ownBanks: ownRows.map((b) => formatBank(b, "own", b.isPinned)),
    savedBanks: savedRows.map((s) => formatBank(s.bank, "saved", s.isPinned)),
    sharedBanks: sharedRows.map((b) => formatBank(b, "shared", false)),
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
  const parsed = createBankSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  let resolvedSubject = { subjectId: null as number | null, subjectName: null as string | null };
  try {
    resolvedSubject = await resolveOrCreateSubject(
      teacher.departmentId,
      teacher.id,
      parsed.data.subjectId,
      parsed.data.subject,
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

  const created = await prisma.questionBank.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      subject: resolvedSubject.subjectName,
      subjectId: resolvedSubject.subjectId,
      departmentId: teacher.departmentId,
      visibility: parsed.data.visibility,
      allowSelfPractice: parsed.data.allowSelfPractice,
      createdBy: teacher.id,
    },
  });

  return ok(
    {
      id: created.id,
      name: created.name,
      subjectId: created.subjectId,
      subject: created.subject,
      visibility: created.visibility,
      allowSelfPractice: created.allowSelfPractice,
    },
    { status: 201 },
  );
}
