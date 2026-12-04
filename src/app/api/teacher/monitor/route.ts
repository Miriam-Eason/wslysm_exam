// GET /api/teacher/monitor — 教师端班级课程学情监控总览
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { getClassMonitorOverview, validateMonitorRangeQuery } from "@/lib/teacher-monitor";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const sp = req.nextUrl.searchParams;
  const classId = Number(sp.get("classId"));
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "请选择有效的授课班级");
  }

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

  const overview = await getClassMonitorOverview(g.userId, classId, {
    subjectKey: sp.get("subject"),
    ...rangeInput,
  });
  if (!overview) {
    return fail("FORBIDDEN", "班级不存在或未加入你的授课列表");
  }

  return ok(overview);
}
