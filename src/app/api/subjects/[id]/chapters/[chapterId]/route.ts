// PATCH / DELETE /api/subjects/[id]/chapters/[chapterId] — 课程章节重命名/排序与删除
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { normalizeChapterName, requireSubjectChapterAccess } from "@/lib/course-chapters";
import { updateChapterSchema } from "@/lib/validations/chapter";

function parseChapterId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; chapterId: string }> },
) {
  const p = await params;
  const access = await requireSubjectChapterAccess(p.id);
  if ("error" in access) return access.error;

  const chapterId = parseChapterId(p.chapterId);
  if (!chapterId) return fail("VALIDATION", "无效的章节 ID");

  const body = await req.json().catch(() => null);
  const parsed = updateChapterSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  let normalizedName: string | undefined;
  if (parsed.data.name !== undefined) {
    const norm = normalizeChapterName(parsed.data.name);
    if (!norm) return fail("VALIDATION", "章节名称不能为空");
    normalizedName = norm;
  }

  const existing = await prisma.courseChapter.findUnique({
    where: { id: chapterId },
    select: { id: true, subjectId: true, name: true },
  });
  if (!existing || existing.subjectId !== access.subject.id) {
    return fail("NOT_FOUND", "章节不存在");
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      if (normalizedName !== undefined && normalizedName !== existing.name) {
        const dup = await tx.courseChapter.findUnique({
          where: { subjectId_name: { subjectId: access.subject.id, name: normalizedName } },
          select: { id: true },
        });
        if (dup && dup.id !== chapterId) {
          return { conflict: normalizedName } as const;
        }
      }

      const updated = await tx.courseChapter.update({
        where: { id: chapterId },
        data: {
          ...(normalizedName !== undefined && { name: normalizedName }),
          ...(parsed.data.sortOrder !== undefined && { sortOrder: parsed.data.sortOrder }),
        },
        select: {
          id: true,
          name: true,
          sortOrder: true,
          _count: { select: { questions: true } },
        },
      });

      if (normalizedName !== undefined && normalizedName !== existing.name) {
        await tx.question.updateMany({
          where: { chapterId },
          data: { unit: normalizedName },
        });
      }

      return { updated } as const;
    });

    if ("conflict" in result) {
      return fail("CONFLICT", `该科目下已存在同名章节「${result.conflict}」`);
    }

    return ok({
      id: result.updated.id,
      name: result.updated.name,
      sortOrder: result.updated.sortOrder,
      questionCount: result.updated._count.questions,
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `该科目下已存在同名章节「${normalizedName ?? existing.name}」`);
    }
    throw e;
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; chapterId: string }> },
) {
  const p = await params;
  const access = await requireSubjectChapterAccess(p.id);
  if ("error" in access) return access.error;

  const chapterId = parseChapterId(p.chapterId);
  if (!chapterId) return fail("VALIDATION", "无效的章节 ID");

  const existing = await prisma.courseChapter.findUnique({
    where: { id: chapterId },
    select: {
      id: true,
      subjectId: true,
      _count: { select: { questions: true } },
    },
  });
  if (!existing || existing.subjectId !== access.subject.id) {
    return fail("NOT_FOUND", "章节不存在");
  }

  if (existing._count.questions > 0) {
    return fail(
      "CONFLICT",
      `该章节下仍有 ${existing._count.questions} 道题目，请先合并或移出题目后再删除`,
    );
  }

  await prisma.courseChapter.delete({ where: { id: chapterId } });
  return ok({ id: chapterId, deleted: true });
}
