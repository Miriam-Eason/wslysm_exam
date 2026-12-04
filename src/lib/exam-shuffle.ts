// 考试题目与选项的确定性乱序与双向 key 映射（基于 attemptId 保证断点续答与结果回看一致）
import { letterForIndex, type QuestionOption } from "@/lib/question";

/**
 * 基于 seed 的 Fisher-Yates 乱序（LCG）。
 * 保持算法与种子口径不变，确保线上已有作答的乱序排列与结果映射完全兼容。
 */
export function seededShuffle<T>(arr: T[], seed: number): T[] {
  const result = [...arr];
  let s = (seed ^ 0xdeadbeef) >>> 0;
  for (let i = result.length - 1; i > 0; i--) {
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = s ^ (s >>> 16);
    const j = ((s >>> 0) % (i + 1) + (i + 1)) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 按考试随机题序设置对题目排列并计算展示序号 displayOrder。
 */
export function orderExamQuestions<T extends { id: number; order: number }>(
  raw: T[],
  shuffleQuestions: boolean,
  attemptId: number,
): Array<T & { displayOrder: number }> {
  const ordered = shuffleQuestions ? seededShuffle(raw, attemptId) : [...raw];
  return ordered.map((q, idx) => ({
    ...q,
    displayOrder: shuffleQuestions ? idx + 1 : q.order,
  }));
}

export type OptionShuffleMapping = {
  displayOptions: QuestionOption[] | null;
  canonicalToDisplay: Map<string, string>;
  displayToCanonical: Map<string, string>;
};

/**
 * 构建单道题在指定 attempt 下的选项展示列表及双向 key 映射。
 * 开启 shuffleOptions 时，打乱选项文本顺序后按展示位置重编 key 为 A、B、C、D...，
 * 确保原题 key 不下发给学生端。
 */
export function buildOptionShuffleMapping(
  rawOptions: unknown,
  examQuestionId: number,
  attemptId: number,
  shuffleOptions: boolean,
): OptionShuffleMapping {
  if (!Array.isArray(rawOptions)) {
    return {
      displayOptions: null,
      canonicalToDisplay: new Map(),
      displayToCanonical: new Map(),
    };
  }

  const opts = rawOptions as QuestionOption[];
  const canonicalToDisplay = new Map<string, string>();
  const displayToCanonical = new Map<string, string>();

  if (!shuffleOptions) {
    const displayOptions = opts.map((opt) => {
      canonicalToDisplay.set(opt.key, opt.key);
      displayToCanonical.set(opt.key, opt.key);
      return { key: opt.key, text: opt.text };
    });
    return { displayOptions, canonicalToDisplay, displayToCanonical };
  }

  const shuffled = seededShuffle(opts, attemptId + examQuestionId);
  const displayOptions = shuffled.map((opt, idx) => {
    const displayKey = letterForIndex(idx);
    canonicalToDisplay.set(opt.key, displayKey);
    displayToCanonical.set(displayKey, opt.key);
    return { key: displayKey, text: opt.text };
  });

  return { displayOptions, canonicalToDisplay, displayToCanonical };
}

function isChoiceType(type: string): boolean {
  return type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE";
}

/**
 * 将数据库存储的原题规范答案/作答 key 映射为本次作答展示 key（多选按字母升序排列）。
 */
export function mapChoiceKeysToDisplay(
  type: string,
  value: unknown,
  canonicalToDisplay: Map<string, string>,
): unknown {
  if (!isChoiceType(type) || !Array.isArray(value)) {
    return value;
  }

  const mapped: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const displayKey = canonicalToDisplay.get(item);
    if (displayKey && !seen.has(displayKey)) {
      seen.add(displayKey);
      mapped.push(displayKey);
    }
  }
  mapped.sort((a, b) => a.localeCompare(b));
  return mapped;
}

/**
 * 将前端提交的展示 key 还原为数据库存储的原题规范 key。
 * 非法展示 key 映射为空字符串 ""（永不命中合法选项），防止异常请求被裁剪成有效答案。
 */
export function mapChoiceKeysToCanonical(
  type: string,
  value: unknown,
  displayToCanonical: Map<string, string>,
): unknown {
  if (!isChoiceType(type) || !Array.isArray(value)) {
    return value;
  }

  const mapped: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const canonicalKey =
      typeof item === "string" ? (displayToCanonical.get(item) ?? "") : "";
    if (!seen.has(canonicalKey)) {
      seen.add(canonicalKey);
      mapped.push(canonicalKey);
    }
  }
  if (type === "MULTIPLE_CHOICE") {
    mapped.sort((a, b) => a.localeCompare(b));
  }
  return mapped;
}
