import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { analyzeQuestionImportBatch } from "@/lib/import/question-import";
import { readImportRequest } from "@/lib/import/question-import-request";
import { InvalidQuestionIdentityError, loadQuestionIdentities } from "@/lib/question-duplicates";
import { naturalChapterCompare, normalizeChapterName } from "@/lib/course-chapters";
import { canWriteRole, getBankAccessRole, getTeacherContext } from "@/lib/teacher-access";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;
  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");
  const bankId = Number((await params).id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");
  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canWriteRole(access.role)) return fail("FORBIDDEN", "无权操作该题库");
  const bank = access.bank;
  const request = await readImportRequest(req);
  if ("error" in request) return fail("VALIDATION", request.error);
  try {
    const existing = await loadQuestionIdentities(prisma, bankId);
    const result = analyzeQuestionImportBatch(request.files, existing);

    let chaptersPreview: { matched: string[]; toCreate: string[] } = { matched: [], toCreate: [] };
    if (bank.subjectId !== null) {
      const unitSet = new Set<string>();
      for (const file of result.files) {
        for (const row of file.importable) {
          const norm = normalizeChapterName(row.input.unit);
          if (norm) unitSet.add(norm);
        }
      }
      if (unitSet.size > 0) {
        const existingChapters = await prisma.courseChapter.findMany({
          where: { subjectId: bank.subjectId, name: { in: [...unitSet] } },
          select: { name: true },
        });
        const existingSet = new Set(existingChapters.map((c) => c.name));
        chaptersPreview = {
          matched: [...unitSet].filter((u) => existingSet.has(u)).sort(naturalChapterCompare),
          toCreate: [...unitSet].filter((u) => !existingSet.has(u)).sort(naturalChapterCompare),
        };
      }
    }

    return ok({
      files: result.files.map(file => ({ index: file.index, name: file.name, error: file.error, summary: file.summary, issues: file.issues })),
      summary: result.summary,
      chaptersPreview,
    });
  } catch (error) {
    if (error instanceof InvalidQuestionIdentityError) return fail("CONFLICT", `题库中题目 ${error.questionId} 的身份数据无效，请先检查该题`);
    throw error;
  }
}
