// 教师端：本系部科目列表与快捷新建（Combobox）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { upsertTeacherSubjectSchema } from "@/lib/validations/subject";
import {
  getTeacherContext,
  normalizeSubjectName,
  subjectColorForName,
} from "@/lib/teacher-access";

export async function GET() {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  if (!teacher.departmentId) {
    return ok({ department: null, subjects: [] });
  }

  const [dept, subjects] = await Promise.all([
    prisma.department.findUnique({
      where: { id: teacher.departmentId },
      select: { id: true, name: true },
    }),
    prisma.subject.findMany({
      where: { departmentId: teacher.departmentId },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            banks: true,
            papers: { where: { deletedAt: null } },
          },
        },
      },
    }),
  ]);

  return ok({
    department: dept,
    subjects: subjects.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color ?? subjectColorForName(s.name),
      bankCount: s._count.banks,
      paperCount: s._count.papers,
    })),
  });
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");
  if (!teacher.departmentId) {
    return fail("VALIDATION", "当前账号尚未分配所属系部，请联系管理员设置系部");
  }

  const body = await req.json().catch(() => null);
  const parsed = upsertTeacherSubjectSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const name = normalizeSubjectName(parsed.data.name);
  if (!name) return fail("VALIDATION", "科目名称不能为空");

  const subject = await prisma.subject.upsert({
    where: {
      departmentId_name: { departmentId: teacher.departmentId, name },
    },
    update: {},
    create: {
      departmentId: teacher.departmentId,
      name,
      color: parsed.data.color || subjectColorForName(name),
      createdBy: teacher.id,
    },
  });

  return ok(
    {
      id: subject.id,
      name: subject.name,
      color: subject.color ?? subjectColorForName(subject.name),
    },
    { status: 201 },
  );
}
