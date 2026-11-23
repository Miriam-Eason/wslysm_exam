// GET /api/student/exams — 学生可见的考试与练习列表（含科目信息与已交卷过期保留）
import { ok } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { loadStudentVisibleExams } from "@/lib/student-practice";

export async function GET() {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const items = await loadStudentVisibleExams(g.userId);
  return ok(items);
}
