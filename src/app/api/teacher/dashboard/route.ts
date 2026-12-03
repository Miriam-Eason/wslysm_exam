// GET /api/teacher/dashboard — 教师端仪表盘极简聚合接口
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { getTeacherDashboard, normalizeDashboardRange } from "@/lib/teacher-dashboard";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const rangeParam = req.nextUrl.searchParams.get("range");
  const range = normalizeDashboardRange(rangeParam);
  if (!range) {
    return fail("VALIDATION", "无效的统计周期");
  }

  const data = await getTeacherDashboard(g.userId, range);
  return ok(data);
}
