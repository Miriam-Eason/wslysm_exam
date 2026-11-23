// 超管：系部列表与新建
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createDepartmentSchema } from "@/lib/validations/department";

export async function GET() {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const departments = await prisma.department.findMany({
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    include: {
      _count: {
        select: {
          teachers: true,
          subjects: true,
          banks: true,
          papers: { where: { deletedAt: null } },
        },
      },
    },
  });

  return ok(
    departments.map((d) => ({
      id: d.id,
      name: d.name,
      sortOrder: d.sortOrder,
      teacherCount: d._count.teachers,
      subjectCount: d._count.subjects,
      bankCount: d._count.banks,
      paperCount: d._count.papers,
      createdAt: d.createdAt,
    })),
  );
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const body = await req.json().catch(() => null);
  const parsed = createDepartmentSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  try {
    const created = await prisma.department.create({
      data: {
        name: parsed.data.name,
        sortOrder: parsed.data.sortOrder,
      },
    });
    return ok(created, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `系部「${parsed.data.name}」已存在`);
    }
    throw e;
  }
}
