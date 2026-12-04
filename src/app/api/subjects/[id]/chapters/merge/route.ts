// POST /api/subjects/[id]/chapters/merge — 同科目内合并课程章节（重指题目并删除源章节）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireSubjectChapterAccess } from "@/lib/course-chapters";
import { mergeChaptersSchema } from "@/lib/validations/chapter";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const access = await requireSubjectChapterAccess((await params).id);
  if ("error" in access) return access.error;

  const body = await req.json().catch(() => null);
  const parsed = mergeChaptersSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const targetId = parsed.data.targetChapterId;
  const sourceIds = [...new Set(parsed.data.sourceChapterIds)].filter((id) => id !== targetId);
  if (sourceIds.length === 0) {
    return fail("VALIDATION", "待合并的源章节不能与目标章节相同");
  }

  const chapters = await prisma.courseChapter.findMany({
    where: {
      subjectId: access.subject.id,
      id: { in: [targetId, ...sourceIds] },
    },
    select: { id: true, name: true },
  });

  const target = chapters.find((c) => c.id === targetId);
  if (!target) {
    return fail("NOT_FOUND", "目标章节不存在或不属于该科目");
  }
  if (chapters.length !== 1 + sourceIds.length) {
    return fail("NOT_FOUND", "部分待合并章节不存在或不属于该科目");
  }

  const result = await prisma.$transaction(async (tx) => {
    const moved = await tx.question.updateMany({
      where: { chapterId: { in: sourceIds } },
      data: { chapterId: target.id, unit: target.name },
    });
    const deleted = await tx.courseChapter.deleteMany({
      where: { subjectId: access.subject.id, id: { in: sourceIds } },
    });
    return {
      targetChapterId: target.id,
      targetChapterName: target.name,
      mergedCount: deleted.count,
      movedQuestions: moved.count,
    };
  });

  return ok(result);
}
