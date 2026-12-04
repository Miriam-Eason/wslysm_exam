// 收藏 / 取消收藏共享题库
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { canReadRole, getBankAccessRole, getTeacherContext } from "@/lib/teacher-access";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const bankId = parseId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (access.bank.createdBy === teacher.id) {
    return fail("VALIDATION", "自己的题库无需收藏");
  }
  if (!canReadRole(access.role)) {
    return fail("FORBIDDEN", "无权收藏该题库");
  }

  await prisma.teacherSavedBank.upsert({
    where: { teacherId_bankId: { teacherId: teacher.id, bankId } },
    update: {},
    create: { teacherId: teacher.id, bankId },
  });

  return ok({ bankId, saved: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const bankId = parseId((await params).id);
  if (!bankId) return fail("VALIDATION", "无效的题库 ID");

  await prisma.teacherSavedBank.deleteMany({
    where: { teacherId: g.userId, bankId },
  });

  return ok({ bankId, saved: false });
}
