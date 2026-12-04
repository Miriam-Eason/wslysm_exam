// GET /api/teacher/monitor/heatmap — 教师端班级近 N 天学习热力图
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { getClassMonitorHeatmap } from "@/lib/teacher-monitor";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const sp = req.nextUrl.searchParams;
  const classId = Number(sp.get("classId"));
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "请选择有效的授课班级");
  }

  const rawDays = sp.get("days");
  let days = 180;
  if (rawDays !== null && rawDays.trim() !== "") {
    const parsed = Number(rawDays);
    if (!Number.isInteger(parsed) || parsed < 30 || parsed > 365) {
      return fail("VALIDATION", "热力图天数范围应在 30 至 365 天之间");
    }
    days = parsed;
  }

  const heatmap = await getClassMonitorHeatmap(g.userId, classId, {
    subjectKey: sp.get("subject"),
    days,
  });
  if (!heatmap) {
    return fail("FORBIDDEN", "班级不存在或未加入你的授课列表");
  }

  return ok(heatmap);
}
