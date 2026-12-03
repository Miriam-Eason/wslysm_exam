// POST /api/exams/:id/close — 结束/收卷（整场生效，可选是否强收作答中草稿并判分）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { closeExamSchema } from "@/lib/validations/exam";
import { collectInProgressAttemptsInTx } from "@/lib/exam-lifecycle";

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
    select: { id: true, closedAt: true },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const body = await req.json().catch(() => ({}));
  const parsed = closeExamSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return fail("VALIDATION", "参数校验失败", parsed.error.flatten());
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const effectiveClosedAt = exam.closedAt ?? now;
    if (exam.closedAt === null) {
      await tx.exam.update({
        where: { id: examId },
        data: { closedAt: effectiveClosedAt },
      });
    }

    let collectedCount = 0;
    if (parsed.data.collectInProgress) {
      const collected = await collectInProgressAttemptsInTx(tx, examId, now);
      collectedCount = collected.collectedCount;
    }

    const remainingCount = await tx.attempt.count({
      where: {
        examId,
        status: "IN_PROGRESS",
        student: { deletedAt: null },
      },
    });

    return {
      effectiveClosedAt,
      collectedCount,
      remainingCount,
    };
  });

  return ok({
    id: examId,
    closedAt: result.effectiveClosedAt.toISOString(),
    collectedCount: result.collectedCount,
    inProgressCount: result.remainingCount,
  });
}
