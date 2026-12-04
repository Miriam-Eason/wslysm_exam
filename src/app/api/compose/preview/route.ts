// 跨多题库组卷预览：支持 WHOLE / QUICK / DETAILED，跨库去重 + 轮转抽题
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  crossBankComposePreviewSchema,
  dedupeCandidatesAcrossBanks,
  selectQuestionsAcrossBanks,
} from "@/lib/exam-compose";
import { getTeacherContext } from "@/lib/teacher-access";
import { loadReadableBanksQuestions } from "@/lib/compose-server";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = crossBankComposePreviewSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { bankIds, mode, rules, defaultScore } = parsed.data;
  const loaded = await loadReadableBanksQuestions(teacher, bankIds);
  if (!loaded.ok) return fail(loaded.code, loaded.message);

  if (mode === "WHOLE") {
    const deduped = dedupeCandidatesAcrossBanks(loaded.questions, bankIds);
    const items = deduped.map((q, idx) => ({
      questionId: q.id,
      bankId: q.bankId,
      bankName: q.bankName,
      order: idx + 1,
      score: defaultScore,
      ruleIndex: 0,
      type: q.type,
      difficulty: q.difficulty,
      unit: q.unit,
      knowledgePoint: q.knowledgePoint,
      stem: q.stem.length > 100 ? `${q.stem.slice(0, 100)}…` : q.stem,
    }));
    const totalScore = Math.round(items.length * defaultScore * 100) / 100;
    return ok({
      mode,
      totalCount: items.length,
      totalScore,
      ruleResults: [
        {
          index: 0,
          requested: items.length,
          available: items.length,
          taken: items.length,
          shortfall: 0,
        },
      ],
      hasShortfall: false,
      duplicateRemoved: loaded.questions.length - deduped.length,
      items,
    });
  }

  if (rules.length === 0) {
    return fail("VALIDATION", "请至少配置一条组卷规则");
  }

  const result = selectQuestionsAcrossBanks(loaded.questions, bankIds, rules);
  const qById = new Map(loaded.questions.map((q) => [q.id, q]));

  const items = result.picks.map((p) => {
    const q = qById.get(p.questionId)!;
    return {
      questionId: p.questionId,
      bankId: q.bankId,
      bankName: q.bankName,
      order: p.order,
      score: p.score,
      ruleIndex: p.ruleIndex,
      type: q.type,
      difficulty: q.difficulty,
      unit: q.unit,
      knowledgePoint: q.knowledgePoint,
      stem: q.stem.length > 100 ? `${q.stem.slice(0, 100)}…` : q.stem,
    };
  });

  return ok({
    mode,
    totalCount: result.totalCount,
    totalScore: result.totalScore,
    ruleResults: result.ruleResults,
    hasShortfall: result.ruleResults.some((r) => r.shortfall > 0),
    duplicateRemoved: loaded.questions.length - dedupeCandidatesAcrossBanks(loaded.questions, bankIds).length,
    items,
  });
}
