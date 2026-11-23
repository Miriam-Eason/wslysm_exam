// 收藏 / 取消收藏同系部共享试卷
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { canReadPaper, getTeacherContext } from "@/lib/teacher-access";

function parseId(idParam: string): number | null {
  const id = Number(idParam);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const paperId = parseId((await params).id);
  if (!paperId) return fail("VALIDATION", "无效的试卷 ID");

  const paper = await prisma.paper.findUnique({ where: { id: paperId } });
  if (!paper || paper.deletedAt) return fail("NOT_FOUND", "试卷不存在");
  if (paper.createdBy === teacher.id) return fail("VALIDATION", "自己的试卷无需收藏");
  if (!canReadPaper(teacher, paper)) return fail("FORBIDDEN", "仅可收藏本系部共享试卷");

  await prisma.teacherSavedPaper.upsert({
    where: { teacherId_paperId: { teacherId: teacher.id, paperId } },
    update: {},
    create: { teacherId: teacher.id, paperId },
  });

  return ok({ paperId, saved: true });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const paperId = parseId((await params).id);
  if (!paperId) return fail("VALIDATION", "无效的试卷 ID");

  await prisma.teacherSavedPaper.deleteMany({
    where: { teacherId: g.userId, paperId },
  });

  return ok({ paperId, saved: false });
}
