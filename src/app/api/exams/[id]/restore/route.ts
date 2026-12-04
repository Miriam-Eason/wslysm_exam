// 恢复上架已软删除的考试
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const examId = Number((await params).id);
  if (!Number.isInteger(examId) || examId <= 0) return fail("VALIDATION", "无效的考试 ID");

  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId },
    select: { id: true, deletedAt: true },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  await prisma.exam.update({
    where: { id: examId },
    data: { deletedAt: null },
  });

  return ok({ id: examId, restored: true });
}
