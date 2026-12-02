// GET /api/exams/[id]/stats/export?classId= —— 导出 .xlsx 成绩单
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { buildExamStatsWorkbook, type ExportSortKey } from "@/lib/export-stats";

const VALID_SORT_KEYS = new Set<ExportSortKey>([
  "rankSort",
  "studentNo",
  "name",
  "scoreSort",
  "attemptCount",
  "submittedLabel",
]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const examId = Number((await params).id);
  if (!Number.isInteger(examId) || examId <= 0) return fail("VALIDATION", "无效的考试 ID");

  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: g.userId },
    select: { id: true, name: true, type: true },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const sp = req.nextUrl.searchParams;
  const classParam = sp.get("classId");
  const classId = classParam ? Number(classParam) : null;
  const sortParam = sp.get("sortBy");
  const sortBy: ExportSortKey =
    sortParam && VALID_SORT_KEYS.has(sortParam as ExportSortKey)
      ? (sortParam as ExportSortKey)
      : "rankSort";
  const sortDir = sp.get("sortDir") === "desc" ? "desc" : "asc";
  const showRank = sp.get("showRank") !== "0";

  const wb = await buildExamStatsWorkbook(
    examId,
    exam.name,
    classId && Number.isInteger(classId) ? classId : null,
    exam.type,
    { sortBy, sortDir, showRank },
  );
  const buffer = await wb.xlsx.writeBuffer();
  const safeName = exam.name.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 60) || "exam_stats";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${safeName}_成绩单.xlsx`)}`,
      "Cache-Control": "no-store",
    },
  });
}
