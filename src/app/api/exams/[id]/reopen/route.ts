// POST /api/exams/:id/reopen — 继续开放已结束的考试/练习（必要时更新截止时间）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { reopenExamSchema } from "@/lib/validations/exam";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const examId = Number((await params).id);
  if (!Number.isInteger(examId) || examId <= 0) {
    return fail("VALIDATION", "无效的考试 ID");
  }

  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId, deletedAt: null },
    select: { id: true, deadline: true },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const body = await req.json().catch(() => ({}));
  const parsed = reopenExamSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }

  const nextDeadline =
    parsed.data.deadline !== undefined
      ? parsed.data.deadline
        ? new Date(parsed.data.deadline)
        : null
      : exam.deadline;

  if (
    nextDeadline !== null &&
    (Number.isNaN(nextDeadline.getTime()) || nextDeadline.getTime() <= Date.now())
  ) {
    return fail(
      "VALIDATION",
      "原截止时间已过期，请设置新的未来截止时间或选择不设截止",
    );
  }

  const updated = await prisma.exam.update({
    where: { id: examId },
    data: {
      closedAt: null,
      ...(parsed.data.deadline !== undefined ? { deadline: nextDeadline } : {}),
    },
    select: { id: true, deadline: true },
  });

  return ok({
    id: updated.id,
    closedAt: null,
    deadline: updated.deadline?.toISOString() ?? null,
  });
}
