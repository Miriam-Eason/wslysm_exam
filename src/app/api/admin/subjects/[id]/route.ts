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

  const existing = await prisma.subject.findUnique({
    where: { id },
    include: {
      department: { select: { name: true } },
      creator: { select: { name: true } },
    },
  });
  if (!existing) return fail("NOT_FOUND", "科目不存在");

  const targetDeptId = parsed.data.departmentId;
  const movingDept = targetDeptId !== undefined && targetDeptId !== existing.departmentId;

  if (movingDept) {
    const targetDept = await prisma.department.findUnique({
      where: { id: targetDeptId },
      select: { id: true, name: true },
    });
    if (!targetDept) return fail("NOT_FOUND", "目标系部不存在");

    const desiredName = parsed.data.name ?? existing.name;
    const targetSubjects = await prisma.subject.findMany({
      where: { departmentId: targetDeptId },
      select: { name: true },
    });
    const usedNames = new Set(targetSubjects.map((s) => s.name));

    let finalName = desiredName;
    let renamedFrom: string | null = null;
    let renamedTo: string | null = null;

    if (usedNames.has(desiredName)) {
      let suffix = existing.creator?.name?.trim() || "";
      if (!suffix) {
        const firstBank = await prisma.questionBank.findFirst({
          where: { subjectId: id },
          orderBy: { id: "asc" },
          select: { teacher: { select: { name: true } } },
        });
        suffix = firstBank?.teacher?.name?.trim() || "";
      }
      if (!suffix) {
        suffix = existing.department.name;
      }

      const formatCandidate = (base: string, tag: string) => {
        const bracket = `（${tag}）`;
        const maxBase = Math.max(1, 60 - bracket.length);
        return `${base.slice(0, maxBase)}${bracket}`;
      };

      let candidate = formatCandidate(desiredName, suffix);
      let seq = 2;
      while (usedNames.has(candidate)) {
        candidate = formatCandidate(desiredName, `${suffix}${seq}`);
        seq += 1;
      }

      finalName = candidate;
      renamedFrom = desiredName;
      renamedTo = finalName;
    }

    const result = await prisma.$transaction(async (tx) => {
      const next = await tx.subject.update({
        where: { id },
        data: {
          departmentId: targetDeptId,
          name: finalName,
          ...(parsed.data.color !== undefined && { color: parsed.data.color }),
          ...(parsed.data.sortOrder !== undefined && { sortOrder: parsed.data.sortOrder }),
        },
      });

      const [banksRes, papersRes] = await Promise.all([
        tx.questionBank.updateMany({
          where: { subjectId: id },
          data: {
            departmentId: targetDeptId,
            ...(finalName !== existing.name ? { subject: finalName } : {}),
          },
        }),
        tx.paper.updateMany({
          where: { subjectId: id },
          data: { departmentId: targetDeptId },
        }),
        tx.teacherSavedBank.deleteMany({
          where: {
            bank: { subjectId: id },
            teacher: { OR: [{ departmentId: null }, { departmentId: { not: targetDeptId } }] },
          },
        }),
        tx.teacherSavedPaper.deleteMany({
          where: {
            paper: { subjectId: id },
            teacher: { OR: [{ departmentId: null }, { departmentId: { not: targetDeptId } }] },
          },
        }),
      ]);

      return {
        ...next,
        movedDepartment: true,
        renamedFrom,
        renamedTo,
        updatedBanks: banksRes.count,
        updatedPapers: papersRes.count,
      };
    });

    return ok(result);
  }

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
    return ok({ ...updated, movedDepartment: false, renamedFrom: null, renamedTo: null });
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
