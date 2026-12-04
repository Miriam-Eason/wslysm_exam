// GET / POST /api/subjects/[id]/chapters — 课程章节列表与新建
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { normalizeChapterName, requireSubjectChapterAccess } from "@/lib/course-chapters";
import { createChapterSchema } from "@/lib/validations/chapter";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSubjectChapterAccess((await params).id);
  if ("error" in access) return access.error;

  const chapters = await prisma.courseChapter.findMany({
    where: { subjectId: access.subject.id },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      sortOrder: true,
      _count: { select: { questions: true } },
    },
  });

  return ok({
    subject: {
      id: access.subject.id,
      name: access.subject.name,
      color: access.subject.color,
    },
    chapters: chapters.map((ch) => ({
      id: ch.id,
      name: ch.name,
      sortOrder: ch.sortOrder,
      questionCount: ch._count.questions,
    })),
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSubjectChapterAccess((await params).id);
  if ("error" in access) return access.error;

  const body = await req.json().catch(() => null);
  const parsed = createChapterSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const name = normalizeChapterName(parsed.data.name);
  if (!name) return fail("VALIDATION", "章节名称不能为空");

  try {
    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.courseChapter.findUnique({
        where: { subjectId_name: { subjectId: access.subject.id, name } },
        select: { id: true },
      });
      if (existing) return null;

      const agg = await tx.courseChapter.aggregate({
        where: { subjectId: access.subject.id },
        _max: { sortOrder: true },
      });
      const nextSortOrder = (agg._max.sortOrder ?? 0) + 10;

      return tx.courseChapter.create({
        data: {
          subjectId: access.subject.id,
          name,
          sortOrder: nextSortOrder,
          createdBy: access.teacher.id,
        },
        select: { id: true, name: true, sortOrder: true },
      });
    });

    if (!created) {
      return fail("CONFLICT", `该科目下已存在同名章节「${name}」`);
    }

    return ok(
      {
        id: created.id,
        name: created.name,
        sortOrder: created.sortOrder,
        questionCount: 0,
      },
      { status: 201 },
    );
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", `该科目下已存在同名章节「${name}」`);
    }
    throw e;
  }
}
