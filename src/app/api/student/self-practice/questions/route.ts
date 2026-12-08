// GET /api/student/self-practice/questions — 获取自主刷题题目与学生掌握进度（严禁返回 answer、analysis 与题库信息）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { naturalChapterCompare, normalizeChapterName } from "@/lib/course-chapters";
import {
  getStudentPracticeBanks,
  parseSubjectParam,
  UNSET_UNIT_KEY,
} from "@/lib/student-practice";

const DEFAULT_LIMIT = 60;
const MAX_LIMIT = 100;

function parseBoundedInt(raw: string | null, fallback: number, min: number, max: number): number {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function parsePositiveId(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function GET(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const sp = req.nextUrl.searchParams;
  const parsedSubject = parseSubjectParam(sp.get("subjectId"));
  if (!parsedSubject.valid) {
    return fail("VALIDATION", "请提供有效的 subjectId");
  }

  const chapterParam = sp.get("chapter") ?? "all";
  const rangeParam = sp.get("range") ?? "all";
  const range =
    rangeParam === "unseen" || rangeParam === "wrong" ? rangeParam : "all";
  const flaggedOnly = sp.get("flaggedOnly") === "true";
  const limit = parseBoundedInt(sp.get("limit"), DEFAULT_LIMIT, 1, MAX_LIMIT);
  const offset = parseBoundedInt(sp.get("offset"), 0, 0, 1_000_000);
  const afterId = parsePositiveId(sp.get("afterId"));

  let filterMode:
    | { kind: "all" }
    | { kind: "unset" }
    | { kind: "chapterId"; chapterId: number }
    | { kind: "unit"; unit: string }
    | { kind: "legacy"; unit: string };

  if (chapterParam === "all") {
    filterMode = { kind: "all" };
  } else if (chapterParam === UNSET_UNIT_KEY) {
    filterMode = { kind: "unset" };
  } else if (chapterParam.startsWith("ch:")) {
    const rawId = chapterParam.slice(3);
    if (!/^\d+$/.test(rawId) || Number(rawId) <= 0) {
      return fail("VALIDATION", "无效的章节标识");
    }
    filterMode = { kind: "chapterId", chapterId: Number(rawId) };
  } else if (chapterParam.startsWith("unit:")) {
    const norm = normalizeChapterName(chapterParam.slice(5));
    if (!norm) {
      return ok({ questions: [], total: 0, hasMore: false });
    }
    filterMode = { kind: "unit", unit: norm };
  } else {
    const norm = normalizeChapterName(chapterParam);
    if (!norm) {
      filterMode = { kind: "unset" };
    } else {
      filterMode = { kind: "legacy", unit: norm };
    }
  }

  // 统一按课程聚合全部开放自主刷题题库（忽略 bankId，不跨库去重）
  const openBanks = await getStudentPracticeBanks(
    studentId,
    parsedSubject.subjectId,
  );
  const targetBankIds = openBanks.map((b) => b.id);

  if (targetBankIds.length === 0) {
    return ok({ questions: [], total: 0, hasMore: false });
  }

  const chapterCondition =
    filterMode.kind === "chapterId"
      ? Prisma.sql`AND q.chapterId = ${filterMode.chapterId}`
      : filterMode.kind === "unit" || filterMode.kind === "unset"
        ? Prisma.sql`AND q.chapterId IS NULL`
        : Prisma.empty;

  const flaggedCondition = flaggedOnly ? Prisma.sql`AND p.isFlagged = 1` : Prisma.empty;
  const rangeCondition =
    range === "unseen"
      ? Prisma.sql`AND (p.id IS NULL OR p.attemptCount = 0)`
      : range === "wrong"
        ? Prisma.sql`AND p.lastResult = 0`
        : Prisma.empty;

  type LightweightQuestionRow = {
    id: number | bigint;
    chapterId: number | bigint | null;
    unit: string | null;
  };

  const [rawLightRows, courseChapters] = await Promise.all([
    prisma.$queryRaw<LightweightQuestionRow[]>`
      SELECT q.id AS id, q.chapterId AS chapterId, q.unit AS unit
      FROM Question q
      LEFT JOIN StudentQuestionProgress p
        ON p.questionId = q.id AND p.studentId = ${studentId}
      WHERE q.bankId IN (${Prisma.join(targetBankIds)})
      ${chapterCondition}
      ${flaggedCondition}
      ${rangeCondition}
      ORDER BY q.id ASC
    `,
    parsedSubject.subjectId !== null
      ? prisma.courseChapter.findMany({
          where: { subjectId: parsedSubject.subjectId },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { id: true, name: true, sortOrder: true },
        })
      : Promise.resolve([]),
  ]);

  const courseChapterById = new Map<
    number,
    { id: number; name: string; orderIdx: number }
  >();
  courseChapters.forEach((ch, idx) => {
    courseChapterById.set(ch.id, { id: ch.id, name: ch.name, orderIdx: idx });
  });

  type SortableQuestionMeta = { id: number; chapterId: number | null; unit: string | null };

  const lightRows: SortableQuestionMeta[] = rawLightRows.map((r) => ({
    id: Number(r.id),
    chapterId: r.chapterId !== null ? Number(r.chapterId) : null,
    unit: r.unit,
  }));

  const filtered = lightRows.filter((q) => {
    const courseCh =
      q.chapterId !== null ? courseChapterById.get(q.chapterId) : undefined;
    const normUnit = normalizeChapterName(q.unit);

    if (filterMode.kind === "unset") {
      if (courseCh || normUnit !== null) return false;
    } else if (filterMode.kind === "chapterId") {
      if (q.chapterId !== filterMode.chapterId) return false;
    } else if (filterMode.kind === "unit") {
      if (courseCh || normUnit !== filterMode.unit) return false;
    } else if (filterMode.kind === "legacy") {
      const matchedName = courseCh?.name ?? normUnit;
      if (matchedName !== filterMode.unit) return false;
    }
    return true;
  });

  const compareQuestions = (a: SortableQuestionMeta, b: SortableQuestionMeta) => {
    const chA = a.chapterId !== null ? courseChapterById.get(a.chapterId) : undefined;
    const chB = b.chapterId !== null ? courseChapterById.get(b.chapterId) : undefined;
    const unitA = normalizeChapterName(a.unit);
    const unitB = normalizeChapterName(b.unit);

    const tierA = chA ? 0 : unitA ? 1 : 2;
    const tierB = chB ? 0 : unitB ? 1 : 2;
    if (tierA !== tierB) return tierA - tierB;
    if (tierA === 0 && chA && chB && chA.orderIdx !== chB.orderIdx) {
      return chA.orderIdx - chB.orderIdx;
    }
    if (tierA === 1 && unitA && unitB) {
      const cmp = naturalChapterCompare(unitA, unitB);
      if (cmp !== 0) return cmp;
    }
    return a.id - b.id;
  };

  filtered.sort(compareQuestions);

  const total = filtered.length;
  let pageRows: SortableQuestionMeta[];
  let hasMore = false;

  if (afterId !== null) {
    const cursorMeta =
      filtered.find((r) => r.id === afterId) ??
      (await prisma.question.findUnique({
        where: { id: afterId },
        select: { id: true, chapterId: true, unit: true },
      }));
    if (cursorMeta) {
      const afterCursor = filtered.filter((r) => compareQuestions(r, cursorMeta) > 0);
      pageRows = afterCursor.slice(0, limit);
      hasMore = afterCursor.length > limit;
    } else {
      pageRows = filtered.slice(offset, offset + limit);
      hasMore = offset + pageRows.length < total;
    }
  } else {
    pageRows = filtered.slice(offset, offset + limit);
    hasMore = offset + pageRows.length < total;
  }

  const pageIds = pageRows.map((r) => r.id);
  if (pageIds.length === 0) {
    return ok({ questions: [], total, hasMore: false });
  }

  // 注意：answer 仅在服务端用于计算 FILL_BLANK 的填空个数 blankCount，绝不下发到响应中；analysis 与 bankName 亦不下发
  const [rows, progressRows] = await Promise.all([
    prisma.question.findMany({
      where: { id: { in: pageIds } },
      select: {
        id: true,
        type: true,
        stem: true,
        options: true,
        answer: true,
        difficulty: true,
        chapterId: true,
        unit: true,
        knowledgePoint: true,
      },
    }),
    prisma.studentQuestionProgress.findMany({
      where: {
        studentId,
        questionId: { in: pageIds },
      },
      select: {
        questionId: true,
        attemptCount: true,
        correctCount: true,
        lastResult: true,
        isMastered: true,
        isFlagged: true,
        lastPracticedAt: true,
      },
    }),
  ]);

  const rowById = new Map(rows.map((r) => [r.id, r]));
  const progressByQ = new Map(progressRows.map((p) => [p.questionId, p]));

  const questions = pageIds
    .map((id) => rowById.get(id))
    .filter((q): q is NonNullable<typeof q> => Boolean(q))
    .map((q) => {
      const prog = progressByQ.get(q.id);
      const courseCh =
        q.chapterId !== null ? courseChapterById.get(q.chapterId) : undefined;
      const blankCount =
        q.type === "FILL_BLANK" && Array.isArray(q.answer)
          ? Math.max(1, q.answer.length)
          : undefined;
      return {
        id: q.id,
        type: q.type,
        stem: q.stem,
        options: q.options,
        blankCount,
        difficulty: q.difficulty,
        chapterId: q.chapterId,
        unit: courseCh?.name ?? normalizeChapterName(q.unit),
        knowledgePoint: (q.knowledgePoint ?? "").trim() || null,
        progress: {
          attemptCount: prog?.attemptCount ?? 0,
          correctCount: prog?.correctCount ?? 0,
          lastResult: prog?.lastResult ?? null,
          isMastered: prog?.isMastered ?? false,
          isFlagged: prog?.isFlagged ?? false,
          lastPracticedAt: prog?.lastPracticedAt
            ? prog.lastPracticedAt.toISOString()
            : null,
        },
      };
    });

  return ok({ questions, total, hasMore });
}
