// GET /api/student/self-practice/chapters — 学生自主刷题章节分布与范围统计
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  canStudentPracticeBank,
  getStudentPracticeBanks,
  parseSubjectParam,
  UNSET_UNIT_KEY,
} from "@/lib/student-practice";

function unitToKey(unit: string | null): string {
  const trimmed = (unit ?? "").trim();
  return trimmed.length > 0 ? trimmed : UNSET_UNIT_KEY;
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

  const rangeParam = sp.get("range") ?? "all";
  const range =
    rangeParam === "unseen" || rangeParam === "wrong" ? rangeParam : "all";
  const bankIdParam = sp.get("bankId") ?? "all";

  const openBanks = await getStudentPracticeBanks(
    studentId,
    parsedSubject.subjectId,
  );

  let targetBankIds: number[];
  if (bankIdParam !== "all") {
    if (!/^\d+$/.test(bankIdParam)) {
      return fail("VALIDATION", "无效的 bankId");
    }
    const reqBankId = Number(bankIdParam);
    const allowed = await canStudentPracticeBank(studentId, reqBankId);
    if (!allowed || allowed.subjectId !== parsedSubject.subjectId) {
      return fail("FORBIDDEN", "该题库未开放自主刷题或无权访问");
    }
    targetBankIds = [reqBankId];
  } else {
    targetBankIds = openBanks.map((b) => b.id);
  }

  if (targetBankIds.length === 0) {
    return ok({
      openBanks,
      bankId: bankIdParam,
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

  const [questions, progressRows] = await Promise.all([
    prisma.question.findMany({
      where: { bankId: { in: targetBankIds } },
      select: { id: true, bankId: true, unit: true },
    }),
    prisma.studentQuestionProgress.findMany({
      where: {
        studentId,
        question: { bankId: { in: targetBankIds } },
      },
      select: {
        questionId: true,
        attemptCount: true,
        lastResult: true,
        isMastered: true,
        isFlagged: true,
      },
    }),
  ]);

  const progressByQ = new Map(progressRows.map((p) => [p.questionId, p]));

  type ChapterBucket = {
    unitKey: string;
    label: string;
    total: number;
    matched: number;
    mastered: number;
    wrong: number;
    unseen: number;
    flagged: number;
  };

  const chapterMap = new Map<string, ChapterBucket>();
  let masteredCount = 0;
  let wrongCount = 0;
  let unseenCount = 0;
  let flaggedCount = 0;
  let matchedTotal = 0;

  for (const q of questions) {
    const prog = progressByQ.get(q.id);
    const isUnseen = !prog || prog.attemptCount === 0;
    const isMastered = Boolean(prog?.isMastered);
    const isWrong = prog?.lastResult === false;
    const isFlagged = Boolean(prog?.isFlagged);

    if (isMastered) masteredCount += 1;
    if (isWrong) wrongCount += 1;
    if (isUnseen) unseenCount += 1;
    if (isFlagged) flaggedCount += 1;

    const matchesRange =
      range === "all" ||
      (range === "unseen" && isUnseen) ||
      (range === "wrong" && isWrong);

    if (matchesRange) matchedTotal += 1;

    const unitKey = unitToKey(q.unit);
    let bucket = chapterMap.get(unitKey);
    if (!bucket) {
      bucket = {
        unitKey,
        label: unitKey === UNSET_UNIT_KEY ? "未分章节" : unitKey,
        total: 0,
        matched: 0,
        mastered: 0,
        wrong: 0,
        unseen: 0,
        flagged: 0,
      };
      chapterMap.set(unitKey, bucket);
    }

    bucket.total += 1;
    if (matchesRange) bucket.matched += 1;
    if (isMastered) bucket.mastered += 1;
    if (isWrong) bucket.wrong += 1;
    if (isUnseen) bucket.unseen += 1;
    if (isFlagged) bucket.flagged += 1;
  }

  const chapters = Array.from(chapterMap.values()).sort((a, b) => {
    if (a.unitKey === UNSET_UNIT_KEY && b.unitKey !== UNSET_UNIT_KEY) return 1;
    if (b.unitKey === UNSET_UNIT_KEY && a.unitKey !== UNSET_UNIT_KEY) return -1;
    return a.label.localeCompare(b.label, "zh-CN");
  });

  return ok({
    openBanks,
    bankId: bankIdParam,
    range,
    totalQuestions: questions.length,
    masteredCount,
    wrongCount,
    unseenCount,
    flaggedCount,
    matchedTotal,
    chapters,
  });
}
