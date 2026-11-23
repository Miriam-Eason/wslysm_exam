// GET /api/exams/[id]/stats/export?classId= —— 导出 .xlsx 成绩单
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { buildExamStatsWorkbook } from "@/lib/export-stats";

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
    select: { id: true, name: true },
  });
  if (!exam) return fail("NOT_FOUND", "考试不存在或无权访问");

  const classParam = req.nextUrl.searchParams.get("classId");
  const classId = classParam ? Number(classParam) : null;

  const wb = await buildExamStatsWorkbook(
    examId,
    exam.name,
    classId && Number.isInteger(classId) ? classId : null,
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
