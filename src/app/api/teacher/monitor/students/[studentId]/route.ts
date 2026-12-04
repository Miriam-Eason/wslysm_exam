// GET /api/teacher/monitor/students/:studentId — 教师端学生个人练习与刷题时间线
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { getStudentMonitorTimeline, validateMonitorRangeQuery } from "@/lib/teacher-monitor";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const studentId = Number((await params).studentId);
  const sp = req.nextUrl.searchParams;
  const classId = Number(sp.get("classId"));

  if (!Number.isInteger(studentId) || studentId <= 0) {
    return fail("VALIDATION", "无效的学生 ID");
  }
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "请选择有效的授课班级");
  }

  const rangeInput = {
    range: sp.get("range"),
    date: sp.get("date"),
    startDate: sp.get("startDate"),
    endDate: sp.get("endDate"),
  };
  const rangeErr = validateMonitorRangeQuery(rangeInput, { allowAll: true });
  if (rangeErr) {
    return fail("VALIDATION", rangeErr);
  }

  const timeline = await getStudentMonitorTimeline(g.userId, classId, studentId, {
    subjectKey: sp.get("subject"),
    ...rangeInput,
  });
  if (!timeline) {
    return fail("NOT_FOUND", "学生不存在于该授课班级或无权访问");
  }

  return ok(timeline);
}
