// 题库内题目批量治理（仅所有者：批量改单元/知识点/难度、批量删题）
import type { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { DIFFICULTIES } from "@/lib/question";
import { resolveChapterForBank } from "@/lib/course-chapters";

const batchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("updateMeta"),
    questionIds: z.array(z.number().int().positive()).min(1).max(200),
    unit: z.string().trim().max(100).nullable().optional(),
    knowledgePoint: z.string().trim().max(100).nullable().optional(),
    difficulty: z.enum(DIFFICULTIES).optional(),
  }),
  z.object({
    action: z.literal("delete"),
    questionIds: z.array(z.number().int().positive()).min(1).max(200),
  }),
]);

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const bankId = Number((await params).id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const bank = await prisma.questionBank.findUnique({ where: { id: bankId } });
  if (!bank) return fail("NOT_FOUND", "题库不存在");
  if (bank.createdBy !== g.userId) return fail("FORBIDDEN", "仅题库创建者可执行批量操作");

  const body = await req.json().catch(() => null);
  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const payload = parsed.data;
  const ids = [...new Set(payload.questionIds)];

  if (payload.action === "delete") {
    const res = await prisma.question.deleteMany({
      where: { bankId, id: { in: ids } },
    });
    return ok({ action: "delete", affected: res.count });
  }

  const hasUnit = payload.unit !== undefined;
  const hasKp = payload.knowledgePoint !== undefined;
  const hasDiff = payload.difficulty !== undefined;

  if (!hasUnit && !hasKp && !hasDiff) {
    return fail("VALIDATION", "请至少指定一项需要修改的维度或难度");
  }

  const res = await prisma.$transaction(async (tx) => {
    const updateData: {
      unit?: string | null;
      chapterId?: number | null;
      knowledgePoint?: string | null;
      difficulty?: "EASY" | "MEDIUM" | "HARD";
    } = {};

    if (hasUnit) {
      const resolved = await resolveChapterForBank(tx, {
        subjectId: bank.subjectId,
        unitRaw: payload.unit,
        createdBy: g.userId,
      });
      updateData.unit = resolved.unit;
      updateData.chapterId = resolved.chapterId;
    }
    if (hasKp) {
      updateData.knowledgePoint = payload.knowledgePoint ? payload.knowledgePoint : null;
    }
    if (hasDiff) {
      updateData.difficulty = payload.difficulty;
    }

    return tx.question.updateMany({
      where: { bankId, id: { in: ids } },
      data: updateData,
    });
  });
  return ok({ action: "updateMeta", affected: res.count });
}
