// GET /api/student/self-practice/questions — 获取自主刷题题目与学生掌握进度（严禁返回 answer、analysis 与题库信息）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { naturalChapterCompare, normalizeChapterName } from "@/lib/course-chapters";
import {
  getStudentPracticeBanks,
  parseSubjectParam,
  UNSET_UNIT_KEY,
} from "@/lib/student-practice";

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
      return ok({ questions: [] });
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
    return ok({ questions: [] });
  }

  const chapterWhere =
    filterMode.kind === "chapterId"
      ? { chapterId: filterMode.chapterId }
      : filterMode.kind === "unit"
        ? { chapterId: null }
        : filterMode.kind === "unset"
          ? { chapterId: null }
          : {};

  // 注意：answer 仅在服务端用于计算 FILL_BLANK 的填空个数 blankCount，绝不下发到响应中；analysis 与 bankName 亦不下发
  const [rows, progressRows, courseChapters] = await Promise.all([
    prisma.question.findMany({
      where: {
        bankId: { in: targetBankIds },
        ...chapterWhere,
      },
      orderBy: [{ id: "asc" }],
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
        question: { bankId: { in: targetBankIds } },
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

  const progressByQ = new Map(progressRows.map((p) => [p.questionId, p]));

  const filtered = rows.filter((q) => {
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

    const prog = progressByQ.get(q.id);
    if (flaggedOnly && !prog?.isFlagged) return false;
    if (range === "unseen" && prog && prog.attemptCount > 0) return false;
    if (range === "wrong" && prog?.lastResult !== false) return false;
    return true;
  });

  filtered.sort((a, b) => {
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
  });

  const questions = filtered.map((q) => {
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

  return ok({ questions });
}
