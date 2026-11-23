// 切换自建或已收藏试卷的置顶状态
import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";

const pinSchema = z.object({ isPinned: z.boolean().optional() });

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const paperId = Number((await params).id);
  if (!Number.isInteger(paperId) || paperId <= 0) return fail("VALIDATION", "无效的试卷 ID");

  const body = await req.json().catch(() => ({}));
  const parsed = pinSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败");

  const paper = await prisma.paper.findUnique({ where: { id: paperId } });
  if (!paper || paper.deletedAt) return fail("NOT_FOUND", "试卷不存在");

  if (paper.createdBy === g.userId) {
    const nextPinned = parsed.data.isPinned ?? !paper.isPinned;
    await prisma.paper.update({ where: { id: paperId }, data: { isPinned: nextPinned } });
    return ok({ paperId, isPinned: nextPinned });
  }

  const saved = await prisma.teacherSavedPaper.findUnique({
    where: { teacherId_paperId: { teacherId: g.userId, paperId } },
  });
  if (!saved) return fail("FORBIDDEN", "请先收藏该共享试卷后再置顶");

  const nextPinned = parsed.data.isPinned ?? !saved.isPinned;
  await prisma.teacherSavedPaper.update({
    where: { teacherId_paperId: { teacherId: g.userId, paperId } },
    data: { isPinned: nextPinned },
  });
  return ok({ paperId, isPinned: nextPinned });
}
