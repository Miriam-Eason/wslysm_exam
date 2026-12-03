// GET /api/teacher/share-targets — 全校系部与教师候选列表（供共享弹窗 MorphSelect 使用）
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";

export async function GET() {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const [departments, teachers] = await Promise.all([
    prisma.department.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        _count: { select: { teachers: true } },
      },
    }),
    prisma.teacher.findMany({
      orderBy: [{ departmentId: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        username: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    }),
  ]);

  return ok({
    departments: departments.map((d) => ({
      id: d.id,
      name: d.name,
      teacherCount: d._count.teachers,
    })),
    teachers: teachers.map((t) => ({
      id: t.id,
      name: t.name,
      username: t.username,
      departmentId: t.departmentId,
      departmentName: t.department?.name ?? null,
    })),
  });
}
