// 超管：批量划转教师所属系部（可选同步迁移名下题库、试卷与科目重绑）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { transferDepartmentSchema } from "@/lib/validations/teacher";
import { transferTeachersDepartment } from "@/lib/department-transfer";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const body = await req.json().catch(() => null);
  const parsed = transferDepartmentSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { departmentId, migrateResources } = parsed.data;
  const teacherIds = [...new Set(parsed.data.teacherIds)];

  const targetDept = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!targetDept) return fail("NOT_FOUND", "目标系部不存在");

  const teachers = await prisma.teacher.findMany({
    where: { id: { in: teacherIds } },
    select: { id: true },
  });
  if (teachers.length !== teacherIds.length) {
    return fail("NOT_FOUND", "部分教师账号不存在");
  }

  const result = await prisma.$transaction((tx) =>
    transferTeachersDepartment(tx, {
      teacherIds,
      departmentId,
      migrateResources,
      operatorId: g.userId,
    }),
  );

  return ok({
    updatedTeachers: result.updatedTeachers,
    departmentId,
    departmentName: targetDept.name,
    migratedBanks: result.migratedBanks,
    migratedPapers: result.migratedPapers,
  });
}
