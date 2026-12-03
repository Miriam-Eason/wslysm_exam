// GET /api/teacher/monitor/export — 导出班级学情分析 .xlsx
import { NextResponse, type NextRequest } from "next/server";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  buildMonitorAnalysisWorkbook,
  type MonitorExportSortKey,
  type MonitorExportStatusFilter,
} from "@/lib/export-monitor";
import { validateMonitorRangeQuery, type MonitorParticipationType } from "@/lib/teacher-monitor";

const VALID_SORT_KEYS = new Set<MonitorExportSortKey>([
  "studentNo",
  "name",
  "participationType",
  "totalStudySec",
  "actionsTotal",
  "practiceCount",
  "lastActiveMs",
]);

const VALID_STATUS = new Set<MonitorExportStatusFilter>(["all", "active", "inactive"]);
const VALID_PARTICIPATION = new Set<MonitorParticipationType>([
  "both",
  "exam_only",
  "practice_only",
  "inactive",
]);

export async function GET(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const sp = req.nextUrl.searchParams;
  const classId = Number(sp.get("classId"));
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "请选择有效的授课班级");
  }

  const sortParam = sp.get("sortBy");
  const sortBy: MonitorExportSortKey =
    sortParam && VALID_SORT_KEYS.has(sortParam as MonitorExportSortKey)
      ? (sortParam as MonitorExportSortKey)
      : "totalStudySec";
  const sortDir = sp.get("sortDir") === "asc" ? "asc" : "desc";
  const showIndex = sp.get("showIndex") !== "0";

  const statusParam = sp.get("status");
  const status: MonitorExportStatusFilter =
    statusParam && VALID_STATUS.has(statusParam as MonitorExportStatusFilter)
      ? (statusParam as MonitorExportStatusFilter)
      : "all";

  const partParam = sp.get("participation");
  const participation: MonitorParticipationType | null =
    partParam && VALID_PARTICIPATION.has(partParam as MonitorParticipationType)
      ? (partParam as MonitorParticipationType)
      : null;

  const rangeInput = {
    range: sp.get("range"),
    date: sp.get("date"),
    startDate: sp.get("startDate"),
    endDate: sp.get("endDate"),
  };
  const rangeErr = validateMonitorRangeQuery(rangeInput);
  if (rangeErr) {
    return fail("VALIDATION", rangeErr);
  }

  const result = await buildMonitorAnalysisWorkbook(g.userId, classId, {
    subjectKey: sp.get("subject"),
    ...rangeInput,
    sortBy,
    sortDir,
    showIndex,
    status,
    participation,
    query: sp.get("query"),
  });

  if (!result) {
    return fail("FORBIDDEN", "班级不存在或未加入你的授课列表");
  }

  const buffer = await result.wb.xlsx.writeBuffer();
  const safeClass = result.className.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 40) || "class";
  const safeSubject =
    result.subjectName.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 30) || "all";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${safeClass}_${safeSubject}_学情分析.xlsx`)}`,
      "Cache-Control": "no-store",
    },
  });
}
