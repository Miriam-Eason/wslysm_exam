// 课程章节幂等回填脚本
// 用法（务必核实目标库并已应用 20261201000000_course_chapters 迁移后执行）：
//   npx tsx prisma/backfill-course-chapters.ts
// 特性：仅处理 Question.chapterId IS NULL 且 Question.unit 非空且所属题库已绑定 subjectId 的题目；
//       可重复执行，第二次执行 0 变更。
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const CHUNK_SIZE = 1000;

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

function normalizeChapterName(raw: string | null | undefined): string | null {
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

function compareChapterNames(a: string, b: string): number {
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

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function main() {
  const startedAt = Date.now();

  const candidateQuestions = await prisma.question.findMany({
    where: {
      chapterId: null,
      unit: { not: null },
      bank: { subjectId: { not: null } },
    },
    select: {
      id: true,
      unit: true,
      bank: { select: { subjectId: true } },
    },
  });

  // 按 subjectId -> normalizedName -> questionIds 分组
  const groupedBySubject = new Map<number, Map<string, number[]>>();
  let skippedEmptyUnit = 0;

  for (const q of candidateQuestions) {
    const subjectId = q.bank.subjectId;
    if (subjectId === null) continue;
    const normalized = normalizeChapterName(q.unit);
    if (!normalized) {
      skippedEmptyUnit += 1;
      continue;
    }

    let byName = groupedBySubject.get(subjectId);
    if (!byName) {
      byName = new Map<string, number[]>();
      groupedBySubject.set(subjectId, byName);
    }
    const qIds = byName.get(normalized) ?? [];
    qIds.push(q.id);
    byName.set(normalized, qIds);
  }

  const subjectIds = [...groupedBySubject.keys()];
  let chaptersCreated = 0;
  let chaptersReused = 0;
  let questionsUpdated = 0;

  if (subjectIds.length > 0) {
    const existingChapters = await prisma.courseChapter.findMany({
      where: { subjectId: { in: subjectIds } },
      select: { id: true, subjectId: true, name: true, sortOrder: true },
    });

    const existingBySubject = new Map<number, Map<string, number>>();
    const maxSortBySubject = new Map<number, number>();

    for (const ch of existingChapters) {
      let nameMap = existingBySubject.get(ch.subjectId);
      if (!nameMap) {
        nameMap = new Map<string, number>();
        existingBySubject.set(ch.subjectId, nameMap);
      }
      nameMap.set(ch.name, ch.id);

      const curMax = maxSortBySubject.get(ch.subjectId);
      if (curMax === undefined || ch.sortOrder > curMax) {
        maxSortBySubject.set(ch.subjectId, ch.sortOrder);
      }
    }

    for (const subjectId of subjectIds) {
      const byName = groupedBySubject.get(subjectId)!;
      const existingNameMap = existingBySubject.get(subjectId) ?? new Map<string, number>();
      const sortedNames = [...byName.keys()].sort(compareChapterNames);
      let nextSortOrder = maxSortBySubject.get(subjectId) ?? 0;

      for (const name of sortedNames) {
        let chapterId = existingNameMap.get(name);
        if (chapterId !== undefined) {
          chaptersReused += 1;
        } else {
          nextSortOrder += 10;
          const upserted = await prisma.courseChapter.upsert({
            where: { subjectId_name: { subjectId, name } },
            update: {},
            create: { subjectId, name, sortOrder: nextSortOrder },
            select: { id: true },
          });
          chapterId = upserted.id;
          existingNameMap.set(name, chapterId);
          chaptersCreated += 1;
        }

        const qIds = byName.get(name)!;
        for (const chunk of chunkArray(qIds, CHUNK_SIZE)) {
          const res = await prisma.question.updateMany({
            where: { id: { in: chunk }, chapterId: null },
            data: { chapterId, unit: name },
          });
          questionsUpdated += res.count;
        }
      }
    }
  }

  const summary = {
    candidateQuestions: candidateQuestions.length,
    skippedEmptyUnit,
    subjectsProcessed: subjectIds.length,
    chaptersCreated,
    chaptersReused,
    questionsUpdated,
    elapsedMs: Date.now() - startedAt,
  };

  console.log("Course chapters backfill summary:", JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error("Course chapters backfill failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
