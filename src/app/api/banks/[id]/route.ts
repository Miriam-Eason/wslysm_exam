// 题库详情 / 修改 / 删除（支持同系部只读与转为 PRIVATE 清理他人收藏）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updateBankSchema } from "@/lib/validations/bank";
import {
  canReadBank,
  canWriteBank,
  getTeacherContext,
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

  const bank = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      teacher: { select: { name: true } },
      subjectRef: { select: { id: true, name: true, color: true } },
      _count: { select: { questions: true } },
    },
  });
  if (!bank) return fail("NOT_FOUND", "题库不存在");
  if (!canReadBank(teacher, bank)) return fail("FORBIDDEN", "无权查看该题库");

  const saved = await prisma.teacherSavedBank.findUnique({
    where: { teacherId_bankId: { teacherId: teacher.id, bankId: bank.id } },
  });

  return ok({
    id: bank.id,
    name: bank.name,
    description: bank.description,
    subjectId: bank.subjectId,
    subject: bank.subjectRef?.name ?? bank.subject ?? null,
    visibility: bank.visibility,
    allowSelfPractice: bank.allowSelfPractice,
    isPinned: bank.createdBy === teacher.id ? bank.isPinned : Boolean(saved?.isPinned),
    isOwner: bank.createdBy === teacher.id,
    isSaved: Boolean(saved),
    ownerName: bank.teacher.name,
    copiedFromId: bank.copiedFromId,
    copiedFromTeacherName: bank.copiedFromTeacherName,
    questionCount: bank._count.questions,
    createdAt: bank.createdAt,
    updatedAt: bank.updatedAt,
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const bankId = parseBankId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  const existing = await prisma.questionBank.findUnique({ where: { id: bankId } });
  if (!existing) return fail("NOT_FOUND", "题库不存在");
  if (!canWriteBank(teacher, existing)) return fail("FORBIDDEN", "仅创建者可编辑该题库");

  const body = await req.json().catch(() => null);
  const parsed = updateBankSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  let subjectUpdate: { subjectId?: number | null; subject?: string | null } = {};
  if (parsed.data.subjectId !== undefined || parsed.data.subject !== undefined) {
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

  const nextVisibility = parsed.data.visibility;

  const updated = await prisma.$transaction(async (tx) => {
    const bank = await tx.questionBank.update({
      where: { id: bankId },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description || null,
        }),
        ...subjectUpdate,
        ...(nextVisibility !== undefined && { visibility: nextVisibility }),
        ...(parsed.data.allowSelfPractice !== undefined && {
          allowSelfPractice: parsed.data.allowSelfPractice,
        }),
      },
    });

    if (nextVisibility === "PRIVATE" && existing.visibility !== "PRIVATE") {
      await tx.teacherSavedBank.deleteMany({
        where: { bankId, teacherId: { not: existing.createdBy } },
      });
    }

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
    visibility: updated.visibility,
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
  if (bank.createdBy !== g.userId) return fail("FORBIDDEN", "仅创建者可删除该题库");

  await prisma.questionBank.delete({ where: { id: bankId } });
  return ok({ id: bankId, deleted: true });
}
