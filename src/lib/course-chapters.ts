// 课程章节（CourseChapter）服务与自然排序工具（服务端专用）
import type { Prisma, PrismaClient } from "@prisma/client";
import { fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";

export type ChapterDbClient = Prisma.TransactionClient | PrismaClient;

const CHUNK_SIZE = 500;

const CN_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const CN_UNITS: Record<string, number> = {
  十: 10,
  百: 100,
  千: 1000,
  万: 10000,
};

const CN_PREV_BOUNDARY = /[\s第(（\[【\-_/、.．:：]/;
const CN_NEXT_BOUNDARY = /[\s章节回讲课篇条点部单模阶、.．)）\]】\-_/:：]/;

type SortToken = { type: "num"; value: number } | { type: "str"; value: string };

/**
 * 归一化章节名称：trim、合并连续空白为单空格、截断至 100 字符；空字符串返回 null。
 */
export function normalizeChapterName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().replace(/\s+/g, " ");
  if (!normalized) return null;
  return normalized.slice(0, 100).trimEnd();
}

function parseChineseNumeral(raw: string): number | null {
  if (!raw) return null;
  if (raw.length === 1 && raw in CN_DIGITS) {
    return CN_DIGITS[raw];
  }

  const hasUnit = [...raw].some((ch) => ch in CN_UNITS);
  if (!hasUnit) {
    let val = 0;
    for (const ch of raw) {
      const digit = CN_DIGITS[ch];
      if (digit === undefined) return null;
      val = val * 10 + digit;
    }
    return val;
  }

  let total = 0;
  let section = 0;
  let current = 0;

  for (const ch of raw) {
    if (ch in CN_DIGITS) {
      current = CN_DIGITS[ch];
    } else if (ch in CN_UNITS) {
      const unit = CN_UNITS[ch];
      if (unit === 10000) {
        if (section === 0 && current === 0) return null;
        total += (section + current) * unit;
        section = 0;
        current = 0;
      } else {
        if (current === 0 && unit !== 10) return null;
        section += (current === 0 ? 1 : current) * unit;
        current = 0;
      }
    } else {
      return null;
    }
  }

  return total + section + current;
}

function tokenizeChapterName(text: string): SortToken[] {
  const tokens: SortToken[] = [];
  const regex = /(\d+)|([零〇一二两三四五六七八九十百千万]+)/g;
  let lastIndex = 0;

  const pushStr = (s: string) => {
    if (!s) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.type === "str") {
      prev.value += s;
    } else {
      tokens.push({ type: "str", value: s });
    }
  };

  for (const match of text.matchAll(regex)) {
    const idx = match.index ?? 0;
    const full = match[0];
    if (idx > lastIndex) {
      pushStr(text.slice(lastIndex, idx));
    }

    if (match[1]) {
      tokens.push({ type: "num", value: Number(match[1]) });
    } else if (match[2]) {
      const prevChar = idx > 0 ? text[idx - 1] : "";
      const nextChar = idx + full.length < text.length ? text[idx + full.length] : "";
      const validBoundary =
        (prevChar === "" || CN_PREV_BOUNDARY.test(prevChar)) &&
        (nextChar === "" || CN_NEXT_BOUNDARY.test(nextChar));
      const parsed = validBoundary ? parseChineseNumeral(full) : null;
      if (parsed !== null) {
        tokens.push({ type: "num", value: parsed });
      } else {
        pushStr(full);
      }
    }

    lastIndex = idx + full.length;
  }

  if (lastIndex < text.length) {
    pushStr(text.slice(lastIndex));
  }

  return tokens;
}

/**
 * 章节自然排序：识别阿拉伯数字与常见中文数字（如 第1章 < 第2章 < 第10章、第一章 < 第二章、Unit 1 < Unit 10），
 * 其余部分回退 zh-CN localeCompare。
 */
export function naturalChapterCompare(a: string, b: string): number {
  const ta = tokenizeChapterName(a);
  const tb = tokenizeChapterName(b);
  const len = Math.min(ta.length, tb.length);

  for (let i = 0; i < len; i++) {
    const x = ta[i];
    const y = tb[i];
    if (x.type === "num" && y.type === "num") {
      if (x.value !== y.value) return x.value - y.value;
      continue;
    }
    if (x.type === "num") return -1;
    if (y.type === "num") return 1;
    const cmp = x.value.localeCompare(y.value, "zh-CN");
    if (cmp !== 0) return cmp;
  }

  if (ta.length !== tb.length) {
    return ta.length - tb.length;
  }
  return a.localeCompare(b, "zh-CN");
}

/**
 * 维度列表章节排序：优先按 CourseChapter 顺序（chapterOrderMap），其次自然排序，空值 "" 恒排最后。
 */
export function compareUnitValues(
  a: string,
  b: string,
  chapterOrderMap?: Map<string, number>,
): number {
  if (a === "" && b !== "") return 1;
  if (b === "" && a !== "") return -1;
  if (a === "" && b === "") return 0;

  if (chapterOrderMap) {
    const oa = chapterOrderMap.get(a);
    const ob = chapterOrderMap.get(b);
    if (oa !== undefined && ob !== undefined) {
      if (oa !== ob) return oa - ob;
      return naturalChapterCompare(a, b);
    }
    if (oa !== undefined) return -1;
    if (ob !== undefined) return 1;
  }

  return naturalChapterCompare(a, b);
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * 在指定科目下确保给定章节名列表全部存在（不存在者按自然排序依次追加 sortOrder = max + 10 * (idx + 1)）。
 * 并发下通过 skipDuplicates + 必要时锁定读兜底处理 InnoDB REPEATABLE READ 快照可见性。
 */
export async function ensureCourseChapters(
  tx: ChapterDbClient,
  params: {
    subjectId: number;
    names: readonly (string | null | undefined)[];
    createdBy?: number | null;
  },
): Promise<Map<string, { id: number; name: string }>> {
  const distinctSet = new Set<string>();
  for (const raw of params.names) {
    const norm = normalizeChapterName(raw);
    if (norm) distinctSet.add(norm);
  }

  const result = new Map<string, { id: number; name: string }>();
  if (distinctSet.size === 0) return result;

  const distinctNames = [...distinctSet];
  const existing = await tx.courseChapter.findMany({
    where: { subjectId: params.subjectId },
    select: { id: true, name: true, sortOrder: true },
  });

  let maxSortOrder = 0;
  for (const ch of existing) {
    if (distinctSet.has(ch.name)) {
      result.set(ch.name, { id: ch.id, name: ch.name });
    }
    if (ch.sortOrder > maxSortOrder) {
      maxSortOrder = ch.sortOrder;
    }
  }

  const missing = distinctNames.filter((name) => !result.has(name)).sort(naturalChapterCompare);
  if (missing.length === 0) return result;

  for (let offset = 0; offset < missing.length; offset += CHUNK_SIZE) {
    const batch = missing.slice(offset, offset + CHUNK_SIZE);
    await tx.courseChapter.createMany({
      data: batch.map((name, idx) => ({
        subjectId: params.subjectId,
        name,
        sortOrder: maxSortOrder + 10 * (offset + idx + 1),
        createdBy: params.createdBy ?? null,
      })),
      skipDuplicates: true,
    });
  }

  const createdOrExisting = await tx.courseChapter.findMany({
    where: { subjectId: params.subjectId, name: { in: missing } },
    select: { id: true, name: true },
  });
  for (const ch of createdOrExisting) {
    result.set(ch.name, { id: ch.id, name: ch.name });
  }

  // 若并发事务在当前事务开启快照后才提交了同名章节，非锁定读可能不可见，使用当前读兜底
  if (missing.some((name) => !result.has(name))) {
    const lockedRows = await tx.$queryRaw<{ id: number; name: string }[]>`
      SELECT id, name FROM CourseChapter WHERE subjectId = ${params.subjectId} LOCK IN SHARE MODE
    `;
    for (const ch of lockedRows) {
      if (distinctSet.has(ch.name)) {
        result.set(ch.name, { id: ch.id, name: ch.name });
      }
    }
  }

  return result;
}

/**
 * 解析并（在题库已绑定科目时）自动生成题目对应的 CourseChapter。
 */
export async function resolveChapterForBank(
  tx: ChapterDbClient,
  params: {
    subjectId: number | null;
    unitRaw: string | null | undefined;
    createdBy?: number | null;
  },
): Promise<{ chapterId: number | null; unit: string | null }> {
  const unit = normalizeChapterName(params.unitRaw);
  if (!unit) {
    return { chapterId: null, unit: null };
  }
  if (params.subjectId === null) {
    return { chapterId: null, unit };
  }

  const map = await ensureCourseChapters(tx, {
    subjectId: params.subjectId,
    names: [unit],
    createdBy: params.createdBy,
  });
  const chapter = map.get(unit);
  return {
    chapterId: chapter?.id ?? null,
    unit: chapter?.name ?? unit,
  };
}

/**
 * 题库变更归属科目或跨系部迁移后，同步该题库内所有题目的 chapterId 与归一化 unit。
 */
export async function syncBankQuestionsChaptersToSubject(
  tx: ChapterDbClient,
  params: {
    bankId: number;
    targetSubjectId: number | null;
    operatorId?: number | null;
  },
): Promise<void> {
  if (params.targetSubjectId === null) {
    await tx.question.updateMany({
      where: { bankId: params.bankId, chapterId: { not: null } },
      data: { chapterId: null },
    });
    return;
  }

  const questions = await tx.question.findMany({
    where: { bankId: params.bankId },
    select: { id: true, unit: true, chapterId: true },
  });
  if (questions.length === 0) return;

  const idsByUnit = new Map<string, number[]>();
  const emptyUnitIds: number[] = [];

  for (const q of questions) {
    const norm = normalizeChapterName(q.unit);
    if (!norm) {
      if (q.chapterId !== null || q.unit !== null) {
        emptyUnitIds.push(q.id);
      }
      continue;
    }
    const list = idsByUnit.get(norm) ?? [];
    list.push(q.id);
    idsByUnit.set(norm, list);
  }

  if (emptyUnitIds.length > 0) {
    for (const chunk of chunkArray(emptyUnitIds, CHUNK_SIZE)) {
      await tx.question.updateMany({
        where: { bankId: params.bankId, id: { in: chunk } },
        data: { chapterId: null, unit: null },
      });
    }
  }

  if (idsByUnit.size > 0) {
    const chapterMap = await ensureCourseChapters(tx, {
      subjectId: params.targetSubjectId,
      names: [...idsByUnit.keys()],
      createdBy: params.operatorId,
    });

    for (const [unitName, qIds] of idsByUnit) {
      const ch = chapterMap.get(unitName);
      if (!ch) continue;
      for (const chunk of chunkArray(qIds, CHUNK_SIZE)) {
        await tx.question.updateMany({
          where: { bankId: params.bankId, id: { in: chunk } },
          data: { chapterId: ch.id, unit: ch.name },
        });
      }
    }
  }
}

/**
 * 合并科目删除源科目前，将源科目的 CourseChapter 并入目标主科目：
 * - 同名章节将题目重指到目标章节并删除源章节；
 * - 未碰撞章节直接迁移 subjectId 并顺延 sortOrder，避免 Subject 删除时级联丢失章节。
 */
export async function mergeSubjectChaptersIntoTarget(
  tx: ChapterDbClient,
  params: {
    sourceSubjectIds: number[];
    targetSubjectId: number;
  },
): Promise<void> {
  const sourceIds = [...new Set(params.sourceSubjectIds)].filter(
    (id) => id !== params.targetSubjectId,
  );
  if (sourceIds.length === 0) return;

  const [targetChapters, sourceChapters] = await Promise.all([
    tx.courseChapter.findMany({
      where: { subjectId: params.targetSubjectId },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true, sortOrder: true },
    }),
    tx.courseChapter.findMany({
      where: { subjectId: { in: sourceIds } },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, subjectId: true, name: true, sortOrder: true },
    }),
  ]);

  if (sourceChapters.length === 0) return;

  const targetByName = new Map<string, { id: number; name: string }>();
  let nextSortOrder = 0;

  for (const ch of targetChapters) {
    const key = normalizeChapterName(ch.name) ?? ch.name;
    targetByName.set(key, { id: ch.id, name: ch.name });
    if (ch.sortOrder > nextSortOrder) {
      nextSortOrder = ch.sortOrder;
    }
  }

  for (const sc of sourceChapters) {
    const key = normalizeChapterName(sc.name) ?? sc.name;
    const targetCh = targetByName.get(key);
    if (targetCh) {
      await tx.question.updateMany({
        where: { chapterId: sc.id },
        data: { chapterId: targetCh.id, unit: targetCh.name },
      });
      await tx.courseChapter.delete({ where: { id: sc.id } });
    } else {
      nextSortOrder += 10;
      const movedName = key;
      await tx.courseChapter.update({
        where: { id: sc.id },
        data: {
          subjectId: params.targetSubjectId,
          name: movedName,
          sortOrder: nextSortOrder,
        },
      });
      targetByName.set(key, { id: sc.id, name: movedName });
    }
  }
}

/**
 * 校验当前登录教师（或超管）是否有权管理指定科目的章节。
 */
export async function requireSubjectChapterAccess(subjectIdParam: string) {
  const g = await requireApiRole("teacher");
  if (g.error) return { error: g.error } as const;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return { error: fail("UNAUTHORIZED", "教师账号不存在") } as const;

  const subjectId = Number(subjectIdParam);
  if (!Number.isInteger(subjectId) || subjectId <= 0) {
    return { error: fail("VALIDATION", "无效的科目 ID") } as const;
  }

  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, name: true, color: true, departmentId: true },
  });
  if (!subject) return { error: fail("NOT_FOUND", "科目不存在") } as const;

  let allowed =
    teacher.isAdmin ||
    (teacher.departmentId !== null && subject.departmentId === teacher.departmentId);

  if (!allowed) {
    const managedBank = await prisma.questionBank.findFirst({
      where: {
        subjectId,
        OR: [
          { createdBy: teacher.id },
          { members: { some: { teacherId: teacher.id, role: "MANAGER" } } },
        ],
      },
      select: { id: true },
    });
    allowed = managedBank !== null;
  }

  if (!allowed) {
    return { error: fail("FORBIDDEN", "无权管理该科目的章节") } as const;
  }

  return {
    teacher,
    subject: {
      id: subject.id,
      name: subject.name,
      color: subject.color ?? subjectColorForName(subject.name),
      departmentId: subject.departmentId,
    },
  } as const;
}
