// 超管：系部编辑与保护删除
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updateDepartmentSchema } from "@/lib/validations/department";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const id = parseId((await params).id);
  if (!id) return fail("VALIDATION", "无效的系部 ID");

  const body = await req.json().catch(() => null);
  const parsed = updateDepartmentSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const existing = await prisma.department.findUnique({ where: { id } });
  if (!existing) return fail("NOT_FOUND", "系部不存在");

  try {
    const updated = await prisma.department.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.sortOrder !== undefined && { sortOrder: parsed.data.sortOrder }),
      },
    });
    return ok(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `系部「${parsed.data.name}」已存在`);
    }
    throw e;
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const id = parseId((await params).id);
  if (!id) return fail("VALIDATION", "无效的系部 ID");

  const dept = await prisma.department.findUnique({
    where: { id },
    include: {
      _count: {
        select: { teachers: true, subjects: true, banks: true, papers: true },
      },
    },
  });
  if (!dept) return fail("NOT_FOUND", "系部不存在");

  const { teachers, subjects, banks, papers } = dept._count;
  if (teachers > 0 || subjects > 0 || banks > 0 || papers > 0) {
    return fail(
      "CONFLICT",
      `该系部仍关联 ${teachers} 名教师 / ${subjects} 个科目 / ${banks} 个题库 / ${papers} 份试卷，请先划转或清理后再删除`,
    );
  }

  await prisma.department.delete({ where: { id } });
  return ok({ id, deleted: true });
}
