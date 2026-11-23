// 单题换一换：在同规则候选池内排除已选题及其跨库重复副本，随机抽取 1 道新题
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { pickReplacementQuestion, replaceOneSchema } from "@/lib/exam-compose";
import { getTeacherContext } from "@/lib/teacher-access";
import { loadReadableBanksQuestions } from "@/lib/compose-server";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = replaceOneSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { bankIds, rule, excludeQuestionIds } = parsed.data;
  const loaded = await loadReadableBanksQuestions(teacher, bankIds);
  if (!loaded.ok) return fail(loaded.code, loaded.message);

  const excludeIds = new Set(excludeQuestionIds);
  const excludeKeys = new Set<string>();
  for (const q of loaded.questions) {
    if (excludeIds.has(q.id)) excludeKeys.add(q.identityKey);
  }

  const picked = pickReplacementQuestion(
    loaded.questions,
    bankIds,
    rule,
    excludeIds,
    excludeKeys,
  );
  if (!picked) {
    return fail("CONFLICT", "该规则下已无其他可替换题目");
  }

  return ok({
    questionId: picked.id,
    bankId: picked.bankId,
    bankName: picked.bankName,
    type: picked.type,
    difficulty: picked.difficulty,
    unit: picked.unit,
    knowledgePoint: picked.knowledgePoint,
    stem: picked.stem.length > 100 ? `${picked.stem.slice(0, 100)}…` : picked.stem,
  });
}
