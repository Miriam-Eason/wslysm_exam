// 超管：全校科目字典列表与新建
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createAdminSubjectSchema } from "@/lib/validations/subject";
import { subjectColorForName } from "@/lib/teacher-access";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const deptParam = req.nextUrl.searchParams.get("departmentId");
  const departmentId = deptParam ? Number(deptParam) : null;

  const subjects = await prisma.subject.findMany({
    where: departmentId && Number.isInteger(departmentId) ? { departmentId } : {},
    orderBy: [{ departmentId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
    include: {
      department: { select: { id: true, name: true } },
      _count: {
        select: {
          banks: true,
          papers: { where: { deletedAt: null } },
          exams: { where: { deletedAt: null } },
        },
      },
    },
  });

  return ok(
    subjects.map((s) => ({
      id: s.id,
      departmentId: s.departmentId,
      departmentName: s.department.name,
      name: s.name,
      color: s.color ?? subjectColorForName(s.name),
      sortOrder: s.sortOrder,
      bankCount: s._count.banks,
      paperCount: s._count.papers,
      examCount: s._count.exams,
    })),
  );
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const body = await req.json().catch(() => null);
  const parsed = createAdminSubjectSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const dept = await prisma.department.findUnique({ where: { id: parsed.data.departmentId } });
  if (!dept) return fail("NOT_FOUND", "所属系部不存在");

  try {
    const created = await prisma.subject.create({
      data: {
        departmentId: parsed.data.departmentId,
        name: parsed.data.name,
        color: parsed.data.color || subjectColorForName(parsed.data.name),
        sortOrder: parsed.data.sortOrder,
        createdBy: g.userId,
      },
    });
    return ok(created, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `系部「${dept.name}」下已存在科目「${parsed.data.name}」`);
    }
    throw e;
  }
}
