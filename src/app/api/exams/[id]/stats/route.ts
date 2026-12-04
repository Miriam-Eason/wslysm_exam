// GET /api/exams/:id/stats — 成绩统计（PRD §7-22 / S11）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { getExamStats } from "@/lib/stats";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const examId = Number((await params).id);
  if (!Number.isFinite(examId)) return fail("VALIDATION", "无效的考试 ID");

  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId },
    select: {
      id: true,
      name: true,
      type: true,
      deadline: true,
      closedAt: true,
      deletedAt: true,
    },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const classParam = req.nextUrl.searchParams.get("classId");
  const classId = classParam ? Number(classParam) : null;
  const wrongOnly = req.nextUrl.searchParams.get("wrongOnly") === "1";
  const stats = await getExamStats(
    examId,
    classId && Number.isInteger(classId) ? classId : null,
    { wrongOnly },
  );
  return ok({
    ...stats,
    examMeta: {
      id: exam.id,
      name: exam.name,
      type: exam.type as "EXAM" | "PRACTICE",
      deadline: exam.deadline?.toISOString() ?? null,
      closedAt: exam.closedAt?.toISOString() ?? null,
      isArchived: Boolean(exam.deletedAt),
      serverNowIso: new Date().toISOString(),
    },
  });
}
