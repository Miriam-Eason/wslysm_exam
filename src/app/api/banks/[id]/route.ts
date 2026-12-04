// 题库详情 / 修改（归属者与管理者）/ 删除（仅归属者）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updateBankSchema } from "@/lib/validations/bank";
import {
  canChangeResourceSubject,
  canReadRole,
  canWriteRole,
  getBankAccessRole,
  getTeacherContext,
  normalizeSubjectName,
  resolveOrCreateSubject,
} from "@/lib/teacher-access";
import { syncBankQuestionsChaptersToSubject } from "@/lib/course-chapters";

function parseBankId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const bankId = parseBankId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权查看该题库");

  const [detail, saved] = await Promise.all([
    prisma.questionBank.findUnique({
      where: { id: bankId },
      include: {
        teacher: { select: { name: true, department: { select: { name: true } } } },
        subjectRef: { select: { id: true, name: true, color: true } },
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
        _count: { select: { questions: true } },
      },
    }),
    prisma.teacherSavedBank.findUnique({
      where: { teacherId_bankId: { teacherId: teacher.id, bankId } },
    }),
  ]);
  if (!detail) return fail("NOT_FOUND", "题库不存在");

  return ok({
    id: detail.id,
    name: detail.name,
    description: detail.description,
    subjectId: detail.subjectId,
    subject: detail.subjectRef?.name ?? detail.subject ?? null,
    allowSelfPractice: detail.allowSelfPractice,
    isPinned: detail.createdBy === teacher.id ? detail.isPinned : Boolean(saved?.isPinned),
    isOwner: detail.createdBy === teacher.id,
    accessRole: access.role,
    canWrite: canWriteRole(access.role),
    canChangeSubject: canChangeResourceSubject(teacher, detail, access.role),
    isSaved: Boolean(saved),
    ownerName: detail.teacher.name,
    ownerDepartmentName: detail.teacher.department?.name ?? null,
    membersPreview: detail.members.map((m) => ({
      teacherId: m.teacherId,
      name: m.teacher.name,
      departmentName: m.teacher.department?.name ?? null,
      role: m.role,
    })),
    departmentShareNames: detail.departmentShares.map((d) => d.department.name),
    copiedFromId: detail.copiedFromId,
    copiedFromTeacherName: detail.copiedFromTeacherName,
    questionCount: detail._count.questions,
    createdAt: detail.createdAt,
    updatedAt: detail.updatedAt,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const bankId = parseBankId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canWriteRole(access.role)) return fail("FORBIDDEN", "仅归属者或管理者可编辑该题库");

  const existing = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: { subjectRef: { select: { name: true } } },
  });
  if (!existing) return fail("NOT_FOUND", "题库不存在");

  const body = await req.json().catch(() => null);
  const parsed = updateBankSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const existingSubjectName = existing.subjectRef?.name ?? existing.subject ?? null;
  const inputSubjectName = normalizeSubjectName(parsed.data.subject);
  const isSubjectChanging =
    (parsed.data.subjectId !== undefined && parsed.data.subjectId !== existing.subjectId) ||
    (parsed.data.subject !== undefined &&
      inputSubjectName !== normalizeSubjectName(existingSubjectName));

  let subjectUpdate: { subjectId?: number | null; subject?: string | null } = {};
  if (isSubjectChanging) {
    if (!canChangeResourceSubject(teacher, existing, access.role)) {
      return fail("FORBIDDEN", "外系部管理者不可修改题库所属科目");
    }
    try {
      const resolved = await resolveOrCreateSubject(
        existing.departmentId ?? teacher.departmentId,
        teacher.id,
        parsed.data.subjectId,
        parsed.data.subject,
      );
      subjectUpdate = { subjectId: resolved.subjectId, subject: resolved.subjectName };
    } catch (e) {
      if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
        return fail("NOT_FOUND", "所选科目不存在");
      }
      if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
        return fail("FORBIDDEN", "不能使用其他系部的科目");
      }
      throw e;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const bank = await tx.questionBank.update({
      where: { id: bankId },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description || null,
        }),
        ...subjectUpdate,
        ...(parsed.data.allowSelfPractice !== undefined && {
          allowSelfPractice: parsed.data.allowSelfPractice,
        }),
      },
    });

    if (
      subjectUpdate.subjectId !== undefined &&
      subjectUpdate.subjectId !== existing.subjectId
    ) {
      await syncBankQuestionsChaptersToSubject(tx, {
        bankId,
        targetSubjectId: subjectUpdate.subjectId,
        operatorId: teacher.id,
      });
    }

    return bank;
  });

  return ok({
    id: updated.id,
    name: updated.name,
    subjectId: updated.subjectId,
    subject: updated.subject,
    allowSelfPractice: updated.allowSelfPractice,
  });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const bankId = parseBankId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  const bank = await prisma.questionBank.findUnique({ where: { id: bankId } });
  if (!bank) return fail("NOT_FOUND", "题库不存在");
  if (bank.createdBy !== g.userId) return fail("FORBIDDEN", "仅归属者可删除该题库");

  await prisma.questionBank.delete({ where: { id: bankId } });
  return ok({ id: bankId, deleted: true });
}
