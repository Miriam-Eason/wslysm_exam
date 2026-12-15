// 考试详情 / 修改（含科目与保护性参与班级调整）/ 下架删除
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updateExamSchema } from "@/lib/validations/exam";
import { getTeacherContext, resolveOrCreateSubject } from "@/lib/teacher-access";

async function getExamForWrite(id: number, teacherId: number) {
  return prisma.exam.findFirst({
    where: { id, createdBy: teacherId, deletedAt: null },
    include: { classes: { select: { classId: true, class: { select: { name: true } } } } },
  });
}

async function getLockedClassIdsForExam(examId: number, examClassIds: number[]): Promise<number[]> {
  if (examClassIds.length === 0) return [];
  const attempts = await prisma.attempt.findMany({
    where: { examId },
    select: {
      student: {
        select: {
          enrollments: {
            where: { classId: { in: examClassIds } },
            select: { classId: true },
          },
        },
      },
    },
  });
  const locked = new Set<number>();
  for (const a of attempts) {
    for (const en of a.student.enrollments) {
      locked.add(en.classId);
    }
  }
  return [...locked];
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const { id } = await params;
  const examId = Number(id);
  if (!Number.isFinite(examId)) return fail("VALIDATION", "无效的考试 ID");

  if (req.nextUrl.searchParams.get("metaOnly") === "1") {
    const meta = await prisma.exam.findFirst({
      where: { id: examId, createdBy: g.userId },
      select: {
        id: true,
        deadline: true,
        closedAt: true,
        deletedAt: true,
        _count: { select: { classes: true } },
      },
    });
    if (!meta) return fail("NOT_FOUND", "考试不存在或无权访问");
    const inProgressCount = await prisma.attempt.count({
      where: { examId: meta.id, status: "IN_PROGRESS", student: { deletedAt: null } },
    });
    return ok({
      id: meta.id,
      deadline: meta.deadline,
      closedAt: meta.closedAt,
      deletedAt: meta.deletedAt,
      classCount: meta._count.classes,
      inProgressCount,
    });
  }

  // 允许查看已下架（软删除）考试，用于历史记录查看与恢复上架
  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId },
    include: {
      subjectRef: { select: { id: true, name: true, color: true } },
      paper: { select: { id: true, name: true } },
      examQuestions: { orderBy: { order: "asc" } },
      classes: { include: { class: { select: { id: true, name: true } } } },
      _count: { select: { attempts: true } },
    },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const classIds = exam.classes.map((ec) => ec.class.id);
  const [lockedClassIds, inProgressCount] = await Promise.all([
    getLockedClassIdsForExam(exam.id, classIds),
    prisma.attempt.count({
      where: { examId: exam.id, status: "IN_PROGRESS", student: { deletedAt: null } },
    }),
  ]);

  return ok({
    id: exam.id,
    name: exam.name,
    type: exam.type,
    subjectId: exam.subjectId,
    subject: exam.subjectRef?.name ?? null,
    paperId: exam.paperId,
    paperName: exam.paper?.name ?? null,
    allowRepeat: exam.allowRepeat,
    repeatLimit: exam.repeatLimit,
    deadline: exam.deadline,
    closedAt: exam.closedAt,
    timeLimitSec: exam.timeLimitSec,
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    attemptCount: exam._count.attempts,
    inProgressCount,
    deletedAt: exam.deletedAt,
    classes: exam.classes.map((ec) => ({ id: ec.class.id, name: ec.class.name })),
    lockedClassIds,
    questions: exam.examQuestions.map((q) => ({
      id: q.id,
      order: q.order,
      score: q.score,
      type: q.type,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      analysis: q.analysis,
      sourceId: q.sourceId,
      sourceBankName: q.sourceBankName,
    })),
    createdAt: exam.createdAt,
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const { id } = await params;
  const examId = Number(id);
  if (!Number.isFinite(examId)) return fail("VALIDATION", "无效的考试 ID");

  const exam = await getExamForWrite(examId, g.userId);
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const body = await req.json().catch(() => null);
  const parsed = updateExamSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const data = parsed.data;

  const shuffleChanged =
    (data.shuffleQuestions !== undefined &&
      data.shuffleQuestions !== exam.shuffleQuestions) ||
    (data.shuffleOptions !== undefined &&
      data.shuffleOptions !== exam.shuffleOptions);
  if (shuffleChanged) {
    const attemptCount = await prisma.attempt.count({ where: { examId } });
    if (attemptCount > 0) {
      return fail(
        "CONFLICT",
        "已有学生作答记录，禁止修改随机题序或随机选项设置",
      );
    }
  }

  let subjectUpdate: { subjectId?: number | null } = {};
  if (data.subjectId !== undefined || data.subjectName !== undefined) {
    try {
      const resolved = await resolveOrCreateSubject(
        teacher.departmentId,
        teacher.id,
        data.subjectId,
        data.subjectName,
        { allowAccessibleCrossDepartment: true },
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

  let classDiff: { toAdd: number[]; toRemove: number[] } | null = null;
  if (data.classIds !== undefined) {
    const nextClassIds = [...new Set(data.classIds)];
    const teachingClasses = await prisma.classTeacher.findMany({
      where: { teacherId: g.userId, classId: { in: nextClassIds } },
    });
    if (teachingClasses.length !== nextClassIds.length) {
      return fail("FORBIDDEN", "包含无授课权限的班级");
    }

    const currentIds = exam.classes.map((c) => c.classId);
    const toRemove = currentIds.filter((cid) => !nextClassIds.includes(cid));
    const toAdd = nextClassIds.filter((cid) => !currentIds.includes(cid));

    if (toRemove.length > 0) {
      const locked = await getLockedClassIdsForExam(examId, toRemove);
      if (locked.length > 0) {
        const lockedNames = exam.classes
          .filter((c) => locked.includes(c.classId))
          .map((c) => c.class.name)
          .join("、");
        return fail("CONFLICT", `班级「${lockedNames}」已有学生作答记录，禁止移除`);
      }
    }
    classDiff = { toAdd, toRemove };
  }

  const updated = await prisma.$transaction(async (tx) => {
    const ex = await tx.exam.update({
      where: { id: examId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.type !== undefined && { type: data.type }),
        ...subjectUpdate,
        ...(data.allowRepeat !== undefined && { allowRepeat: data.allowRepeat }),
        ...(data.repeatLimit !== undefined && { repeatLimit: data.repeatLimit }),
        ...(data.deadline !== undefined && {
          deadline: data.deadline ? new Date(data.deadline) : null,
        }),
        ...(data.timeLimitSec !== undefined && { timeLimitSec: data.timeLimitSec }),
        ...(data.shuffleQuestions !== undefined && { shuffleQuestions: data.shuffleQuestions }),
        ...(data.shuffleOptions !== undefined && { shuffleOptions: data.shuffleOptions }),
      },
    });

    if (classDiff) {
      if (classDiff.toRemove.length > 0) {
        await tx.examClass.deleteMany({
          where: { examId, classId: { in: classDiff.toRemove } },
        });
      }
      if (classDiff.toAdd.length > 0) {
        await tx.examClass.createMany({
          data: classDiff.toAdd.map((classId) => ({ examId, classId })),
        });
      }
    }

    return ex;
  });

  return ok({ id: updated.id, name: updated.name });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const { id } = await params;
  const examId = Number(id);
  if (!Number.isFinite(examId)) return fail("VALIDATION", "无效的考试 ID");

  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId, deletedAt: null },
    include: { _count: { select: { attempts: true } } },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  if (exam._count.attempts > 0) {
    // 有作答记录 → 软删除
    await prisma.exam.update({
      where: { id: examId },
      data: { deletedAt: new Date() },
    });
    return ok({ deleted: false, softDeleted: true });
  }

  // 无作答 → 物理删除（ExamQuestion/ExamClass 级联删）
  await prisma.exam.delete({ where: { id: examId } });
  return ok({ deleted: true, softDeleted: false });
}
