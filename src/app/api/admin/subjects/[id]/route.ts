// 超管：科目编辑与删除
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { updateAdminSubjectSchema } from "@/lib/validations/subject";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const id = parseId((await params).id);
  if (!id) return fail("VALIDATION", "无效的科目 ID");

  const body = await req.json().catch(() => null);
  const parsed = updateAdminSubjectSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const existing = await prisma.subject.findUnique({ where: { id } });
  if (!existing) return fail("NOT_FOUND", "科目不存在");

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.subject.update({
        where: { id },
        data: {
          ...(parsed.data.name !== undefined && { name: parsed.data.name }),
          ...(parsed.data.color !== undefined && { color: parsed.data.color }),
          ...(parsed.data.sortOrder !== undefined && { sortOrder: parsed.data.sortOrder }),
        },
      });
      if (parsed.data.name !== undefined && parsed.data.name !== existing.name) {
        await tx.questionBank.updateMany({
          where: { subjectId: id },
          data: { subject: parsed.data.name },
        });
      }
      return next;
    });
    return ok(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `同系部下已存在同名科目「${parsed.data.name}」`);
    }
    throw e;
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const id = parseId((await params).id);
  if (!id) return fail("VALIDATION", "无效的科目 ID");

  const subject = await prisma.subject.findUnique({
    where: { id },
    include: { _count: { select: { banks: true, papers: true, exams: true } } },
  });
  if (!subject) return fail("NOT_FOUND", "科目不存在");

  const { banks, papers, exams } = subject._count;
  if (banks > 0 || papers > 0 || exams > 0) {
    return fail(
      "CONFLICT",
      `该科目仍被 ${banks} 个题库 / ${papers} 份试卷 / ${exams} 场考试引用，请使用「合并科目」归并后再删除`,
    );
  }

  await prisma.subject.delete({ where: { id } });
  return ok({ id, deleted: true });
}
