// 切换自建或已收藏题库的置顶状态
import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";

const pinSchema = z.object({ isPinned: z.boolean().optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const bankId = Number((await params).id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const body = await req.json().catch(() => ({}));
  const parsed = pinSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败");

  const bank = await prisma.questionBank.findUnique({ where: { id: bankId } });
  if (!bank) return fail("NOT_FOUND", "题库不存在");

  if (bank.createdBy === g.userId) {
    const nextPinned = parsed.data.isPinned ?? !bank.isPinned;
    await prisma.questionBank.update({
      where: { id: bankId },
      data: { isPinned: nextPinned },
    });
    return ok({ bankId, isPinned: nextPinned });
  }

  const saved = await prisma.teacherSavedBank.findUnique({
    where: { teacherId_bankId: { teacherId: g.userId, bankId } },
  });
  if (!saved) {
    return fail("FORBIDDEN", "请先收藏该共享题库后再置顶");
  }

  const nextPinned = parsed.data.isPinned ?? !saved.isPinned;
  await prisma.teacherSavedBank.update({
    where: { teacherId_bankId: { teacherId: g.userId, bankId } },
    data: { isPinned: nextPinned },
  });
  return ok({ bankId, isPinned: nextPinned });
}
