// GET /api/student/self-practice/chapters — 学生自主刷题章节分布与范围统计（按课程聚合，不暴露题库）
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

export async function GET(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const sp = req.nextUrl.searchParams;
  const parsedSubject = parseSubjectParam(sp.get("subjectId"));
  if (!parsedSubject.valid) {
    return fail("VALIDATION", "请提供有效的 subjectId");
  }

  const rangeParam = sp.get("range") ?? "all";
  const range =
    rangeParam === "unseen" || rangeParam === "wrong" ? rangeParam : "all";

  // 统一按课程聚合全部开放自主刷题题库（忽略 bankId，不跨库去重）
  const openBanks = await getStudentPracticeBanks(
    studentId,
    parsedSubject.subjectId,
  );
  const targetBankIds = openBanks.map((b) => b.id);

  if (targetBankIds.length === 0) {
    return ok({
      range,
      totalQuestions: 0,
      masteredCount: 0,
      wrongCount: 0,
      unseenCount: 0,
      flaggedCount: 0,
      matchedTotal: 0,
      chapters: [],
    });
  }

  type ChapterAggRow = {
    chapterId: number | bigint | null;
    unit: string | null;
    totalCount: number | bigint;
    masteredCount: number | bigint | null;
    wrongCount: number | bigint | null;
    unseenCount: number | bigint | null;
    flaggedCount: number | bigint | null;
  };

  const [aggRows, courseChapters] = await Promise.all([
    prisma.$queryRaw<ChapterAggRow[]>`
      SELECT
        q.chapterId AS chapterId,
        q.unit AS unit,
        COUNT(*) AS totalCount,
        SUM(CASE WHEN p.isMastered = 1 THEN 1 ELSE 0 END) AS masteredCount,
        SUM(CASE WHEN p.lastResult = 0 THEN 1 ELSE 0 END) AS wrongCount,
        SUM(CASE WHEN p.id IS NULL OR p.attemptCount = 0 THEN 1 ELSE 0 END) AS unseenCount,
        SUM(CASE WHEN p.isFlagged = 1 THEN 1 ELSE 0 END) AS flaggedCount
      FROM Question q
      LEFT JOIN StudentQuestionProgress p
        ON p.questionId = q.id AND p.studentId = ${studentId}
      WHERE q.bankId IN (${Prisma.join(targetBankIds)})
      GROUP BY q.chapterId, q.unit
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

  type ChapterBucket = {
    unitKey: string;
    chapterId: number | null;
    label: string;
    total: number;
    matched: number;
    mastered: number;
    wrong: number;
    unseen: number;
    flagged: number;
    tier: 0 | 1 | 2;
    orderIdx: number;
  };

  const chapterMap = new Map<string, ChapterBucket>();
  let totalQuestions = 0;
  let masteredCount = 0;
  let wrongCount = 0;
  let unseenCount = 0;
  let flaggedCount = 0;
  let matchedTotal = 0;

  for (const row of aggRows) {
    const qChapterId = row.chapterId !== null ? Number(row.chapterId) : null;
    const rowTotal = Number(row.totalCount ?? 0);
    const rowMastered = Number(row.masteredCount ?? 0);
    const rowWrong = Number(row.wrongCount ?? 0);
    const rowUnseen = Number(row.unseenCount ?? 0);
    const rowFlagged = Number(row.flaggedCount ?? 0);
    const rowMatched =
      range === "all" ? rowTotal : range === "unseen" ? rowUnseen : rowWrong;

    totalQuestions += rowTotal;
    masteredCount += rowMastered;
    wrongCount += rowWrong;
    unseenCount += rowUnseen;
    flaggedCount += rowFlagged;
    matchedTotal += rowMatched;

    let unitKey: string;
    let chapterId: number | null = null;
    let label: string;
    let tier: 0 | 1 | 2;
    let orderIdx = 0;

    const courseCh =
      qChapterId !== null ? courseChapterById.get(qChapterId) : undefined;
    if (courseCh) {
      unitKey = `ch:${courseCh.id}`;
      chapterId = courseCh.id;
      label = courseCh.name;
      tier = 0;
      orderIdx = courseCh.orderIdx;
    } else {
      const normUnit = normalizeChapterName(row.unit);
      if (normUnit) {
        unitKey = `unit:${normUnit}`;
        label = normUnit;
        tier = 1;
      } else {
        unitKey = UNSET_UNIT_KEY;
        label = "未分章节";
        tier = 2;
      }
    }

    let bucket = chapterMap.get(unitKey);
    if (!bucket) {
      bucket = {
        unitKey,
        chapterId,
        label,
        total: 0,
        matched: 0,
        mastered: 0,
        wrong: 0,
        unseen: 0,
        flagged: 0,
        tier,
        orderIdx,
      };
      chapterMap.set(unitKey, bucket);
    }

    bucket.total += rowTotal;
    bucket.matched += rowMatched;
    bucket.mastered += rowMastered;
    bucket.wrong += rowWrong;
    bucket.unseen += rowUnseen;
    bucket.flagged += rowFlagged;
  }

  const chapters = Array.from(chapterMap.values())
    .sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier === 0) return a.orderIdx - b.orderIdx;
      if (a.tier === 1) return naturalChapterCompare(a.label, b.label);
      return 0;
    })
    .map((c) => ({
      unitKey: c.unitKey,
      chapterId: c.chapterId,
      label: c.label,
      total: c.total,
      matched: c.matched,
      mastered: c.mastered,
      wrong: c.wrong,
      unseen: c.unseen,
      flagged: c.flagged,
    }));

  return ok({
    range,
    totalQuestions,
    masteredCount,
    wrongCount,
    unseenCount,
    flaggedCount,
    matchedTotal,
    chapters,
  });
}
