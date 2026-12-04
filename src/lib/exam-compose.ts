// 灵活组卷核心：规则解析器 + Zod 校验（S14）
// 三档 UI（整库 / 快捷 / 明细）在前端统一编译为 rules[]，后端只认这一种形态。
// 规则字段语义：null=不限（通配）；""=未标注（该字段为空的题）；具体值=精确匹配（trim 后比较）。
import { z } from "zod";
import { QUESTION_TYPES, DIFFICULTIES, type QType, type Diff } from "@/lib/question";

// ── Zod 校验 ──────────────────────────────────────────────
export const composeRuleSchema = z.object({
  unit: z.string().max(100).nullable().default(null),
  knowledgePoint: z.string().max(100).nullable().default(null),
  type: z.enum(QUESTION_TYPES).nullable().default(null),
  difficulty: z.enum(DIFFICULTIES).nullable().default(null),
  count: z.number().int().min(1, "数量至少 1").max(1000),
  score: z.number().min(0.5, "分值至少 0.5").max(100),
});
export type ComposeRule = z.infer<typeof composeRuleSchema>;

export const composePreviewSchema = z.object({
  mode: z.enum(["QUICK", "DETAILED"]).default("DETAILED"),
  rules: z.array(composeRuleSchema).min(1, "至少一条规则").max(200),
});

export const crossBankDimensionsSchema = z.object({
  bankIds: z.array(z.number().int().positive()).min(1, "请至少选择一个题库").max(50),
});

export const crossBankComposePreviewSchema = z.object({
  bankIds: z.array(z.number().int().positive()).min(1, "请至少选择一个题库").max(50),
  mode: z.enum(["WHOLE", "QUICK", "DETAILED"]).default("DETAILED"),
  rules: z.array(composeRuleSchema).max(200).optional().default([]),
  defaultScore: z.number().min(0.5).max(100).optional().default(2),
});

export const replaceOneSchema = z.object({
  bankIds: z.array(z.number().int().positive()).min(1, "请至少选择一个题库").max(50),
  rule: composeRuleSchema.omit({ count: true }).extend({ count: z.number().int().min(1).default(1) }),
  excludeQuestionIds: z.array(z.number().int().positive()).max(2000).default([]),
});

// ── 解析器 ────────────────────────────────────────────────
export type CandidateQuestion = {
  id: number;
  type: QType;
  difficulty: Diff;
  unit: string | null;
  knowledgePoint: string | null;
};

export type CrossBankCandidate = CandidateQuestion & {
  bankId: number;
  bankName: string;
  identityKey: string;
};

export type ResolvedRule = {
  index: number;
  requested: number; // 规则要求的题数
  available: number; // 匹配且尚未被前序规则占用的题数
  taken: number; // 实际抽中数
  shortfall: number; // 缺口（requested - taken），>0 表示库存不足
};

export type Pick = {
  questionId: number;
  bankId?: number;
  bankName?: string;
  identityKey?: string;
  score: number;
  order: number;
  ruleIndex: number;
};

export type SelectionResult = {
  picks: Pick[];
  ruleResults: ResolvedRule[];
  totalCount: number;
  totalScore: number;
};

export type ComposeRuleFilter = {
  unit: string | null;
  knowledgePoint: string | null;
  type: QType | null;
  difficulty: Diff | null;
};

function norm(v: string | null | undefined): string {
  return (v ?? "").trim();
}

function matches(q: CandidateQuestion, r: ComposeRuleFilter): boolean {
  if (r.type !== null && q.type !== r.type) return false;
  if (r.difficulty !== null && q.difficulty !== r.difficulty) return false;
  if (r.unit !== null && norm(q.unit) !== r.unit) return false;
  if (r.knowledgePoint !== null && norm(q.knowledgePoint) !== r.knowledgePoint) return false;
  return true;
}

// Fisher-Yates（可注入 rng，便于测试确定性）
function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 顺序抽题、抽过即从后续规则候选中排除，保证全卷不重题。
export function selectQuestions(
  questions: CandidateQuestion[],
  rules: ComposeRule[],
  rng: () => number = Math.random,
): SelectionResult {
  const used = new Set<number>();
  const picks: Pick[] = [];
  const ruleResults: ResolvedRule[] = [];
  let order = 1;

  rules.forEach((r, index) => {
    const candidates = questions.filter((q) => !used.has(q.id) && matches(q, r));
    const shuffled = shuffle(candidates, rng);
    const take = Math.min(r.count, shuffled.length);
    for (let i = 0; i < take; i++) {
      used.add(shuffled[i].id);
      picks.push({ questionId: shuffled[i].id, score: r.score, order: order++, ruleIndex: index });
    }
    ruleResults.push({
      index,
      requested: r.count,
      available: candidates.length,
      taken: take,
      shortfall: r.count - take,
    });
  });

  const totalScore = Math.round(picks.reduce((s, p) => s + p.score, 0) * 100) / 100;
  return { picks, ruleResults, totalCount: picks.length, totalScore };
}

/**
 * 跨多题库候选池按 identityKey 去重：按 bankOrder 优先保留前序题库的题目。
 */
export function dedupeCandidatesAcrossBanks<T extends CrossBankCandidate>(
  candidates: T[],
  bankOrder: number[] = [],
): T[] {
  const rank = new Map<number, number>(bankOrder.map((id, idx) => [id, idx]));
  const ordered = candidates.slice().sort((a, b) => {
    const ra = rank.get(a.bankId) ?? Number.MAX_SAFE_INTEGER;
    const rb = rank.get(b.bankId) ?? Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return a.id - b.id;
  });

  const seenKeys = new Set<string>();
  const deduped: T[] = [];
  for (const c of ordered) {
    if (seenKeys.has(c.identityKey)) continue;
    seenKeys.add(c.identityKey);
    deduped.push(c);
  }
  return deduped;
}

/**
 * 跨库联合抽题：先按 identityKey 去重，再对每条规则按 bankId 分桶洗牌并 Round-Robin 轮转取题。
 */
export function selectQuestionsAcrossBanks(
  candidates: CrossBankCandidate[],
  bankOrder: number[],
  rules: ComposeRule[],
  rng: () => number = Math.random,
): SelectionResult {
  const pool = dedupeCandidatesAcrossBanks(candidates, bankOrder);
  const usedIds = new Set<number>();
  const usedKeys = new Set<string>();
  const picks: Pick[] = [];
  const ruleResults: ResolvedRule[] = [];
  let order = 1;

  rules.forEach((r, index) => {
    const matched = pool.filter(
      (q) => !usedIds.has(q.id) && !usedKeys.has(q.identityKey) && matches(q, r),
    );

    const byBank = new Map<number, CrossBankCandidate[]>();
    for (const q of matched) {
      const bucket = byBank.get(q.bankId) ?? [];
      bucket.push(q);
      byBank.set(q.bankId, bucket);
    }

    const orderedBankIds = [
      ...bankOrder.filter((id) => byBank.has(id)),
      ...[...byBank.keys()].filter((id) => !bankOrder.includes(id)).sort((a, b) => a - b),
    ];

    const shuffledBuckets = orderedBankIds.map((id) => shuffle(byBank.get(id)!, rng));
    const bucketIdx = new Array<number>(shuffledBuckets.length).fill(0);

    let taken = 0;
    while (taken < r.count) {
      let pickedInRound = false;
      for (let b = 0; b < shuffledBuckets.length && taken < r.count; b++) {
        const bucket = shuffledBuckets[b];
        if (bucketIdx[b] < bucket.length) {
          const picked = bucket[bucketIdx[b]++];
          usedIds.add(picked.id);
          usedKeys.add(picked.identityKey);
          picks.push({
            questionId: picked.id,
            bankId: picked.bankId,
            bankName: picked.bankName,
            identityKey: picked.identityKey,
            score: r.score,
            order: order++,
            ruleIndex: index,
          });
          taken += 1;
          pickedInRound = true;
        }
      }
      if (!pickedInRound) break;
    }

    ruleResults.push({
      index,
      requested: r.count,
      available: matched.length,
      taken,
      shortfall: r.count - taken,
    });
  });

  const totalScore = Math.round(picks.reduce((s, p) => s + p.score, 0) * 100) / 100;
  return { picks, ruleResults, totalCount: picks.length, totalScore };
}

/**
 * 单题换一换：在同规则候选池内排除已选题目 ID 与相同身份键的跨库副本，随机抽 1 题。
 */
export function pickReplacementQuestion<T extends CrossBankCandidate>(
  candidates: T[],
  bankOrder: number[],
  rule: ComposeRuleFilter,
  excludeIds: Set<number>,
  excludeIdentityKeys: Set<string>,
  rng: () => number = Math.random,
): T | null {
  const pool = dedupeCandidatesAcrossBanks(candidates, bankOrder).filter(
    (q) => !excludeIds.has(q.id) && !excludeIdentityKeys.has(q.identityKey) && matches(q, rule),
  );
  if (pool.length === 0) return null;
  const idx = Math.floor(rng() * pool.length);
  return pool[idx] ?? null;
}
