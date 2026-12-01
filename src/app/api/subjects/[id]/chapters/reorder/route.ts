// POST /api/subjects/[id]/chapters/reorder — 批量重排课程章节顺序
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireSubjectChapterAccess } from "@/lib/course-chapters";
import { reorderChaptersSchema } from "@/lib/validations/chapter";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSubjectChapterAccess((await params).id);
  if ("error" in access) return access.error;

  const body = await req.json().catch(() => null);
  const parsed = reorderChaptersSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const uniqueIds = [...new Set(parsed.data.chapterIds)];
  if (uniqueIds.length !== parsed.data.chapterIds.length) {
    return fail("VALIDATION", "章节排序列表包含重复 ID");
  }

  const existingChapters = await prisma.courseChapter.findMany({
    where: { subjectId: access.subject.id },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  const validIdSet = new Set(existingChapters.map((c) => c.id));
  if (uniqueIds.some((id) => !validIdSet.has(id))) {
    return fail("VALIDATION", "部分章节不存在或不属于该科目");
  }

  const remainingIds = existingChapters
    .map((c) => c.id)
    .filter((id) => !uniqueIds.includes(id));
  const finalOrder = [...uniqueIds, ...remainingIds];

  await prisma.$transaction(
    finalOrder.map((chapterId, idx) =>
      prisma.courseChapter.update({
        where: { id: chapterId },
        data: { sortOrder: (idx + 1) * 10 },
      }),
    ),
  );

  return ok({ updated: uniqueIds.length });
}
