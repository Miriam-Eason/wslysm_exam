// GET /api/student/self-practice/questions — 获取自主刷题题目与学生掌握进度（严禁返回 answer 与 analysis）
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

export async function GET(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const sp = req.nextUrl.searchParams;
  const parsedSubject = parseSubjectParam(sp.get("subjectId"));
  if (!parsedSubject.valid) {
    return fail("VALIDATION", "请提供有效的 subjectId");
  }

  const bankIdParam = sp.get("bankId") ?? "all";
  const chapterParam = sp.get("chapter") ?? "all";
  const rangeParam = sp.get("range") ?? "all";
  const range =
    rangeParam === "unseen" || rangeParam === "wrong" ? rangeParam : "all";
  const flaggedOnly = sp.get("flaggedOnly") === "true";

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
    return ok({ questions: [] });
  }

  const bankNameMap = new Map(openBanks.map((b) => [b.id, b.name]));

  const unitWhere =
    chapterParam === "all"
      ? {}
      : chapterParam === UNSET_UNIT_KEY
        ? { OR: [{ unit: null }, { unit: "" }] }
        : { unit: chapterParam };

  // 注意：answer 仅在服务端用于计算 FILL_BLANK 的填空个数 blankCount，绝不下发到响应中；analysis 亦不下发
  const [rows, progressRows] = await Promise.all([
    prisma.question.findMany({
      where: {
        bankId: { in: targetBankIds },
        ...unitWhere,
      },
      orderBy: [{ bankId: "asc" }, { id: "asc" }],
      select: {
        id: true,
        bankId: true,
        type: true,
        stem: true,
        options: true,
        answer: true,
        difficulty: true,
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
  ]);

  const progressByQ = new Map(progressRows.map((p) => [p.questionId, p]));

  const questions = rows
    .filter((q) => {
      // 确保当 chapter=指定文本时匹配 trim 后的值
      if (
        chapterParam !== "all" &&
        chapterParam !== UNSET_UNIT_KEY &&
        (q.unit ?? "").trim() !== chapterParam
      ) {
        return false;
      }
      if (chapterParam === UNSET_UNIT_KEY && (q.unit ?? "").trim() !== "") {
        return false;
      }

      const prog = progressByQ.get(q.id);
      if (flaggedOnly && !prog?.isFlagged) return false;
      if (range === "unseen" && prog && prog.attemptCount > 0) return false;
      if (range === "wrong" && prog?.lastResult !== false) return false;
      return true;
    })
    .map((q) => {
      const prog = progressByQ.get(q.id);
      const blankCount =
        q.type === "FILL_BLANK" && Array.isArray(q.answer)
          ? Math.max(1, q.answer.length)
          : undefined;
      return {
        id: q.id,
        bankId: q.bankId,
        bankName: bankNameMap.get(q.bankId) ?? "",
        type: q.type,
        stem: q.stem,
        options: q.options,
        blankCount,
        difficulty: q.difficulty,
        unit: (q.unit ?? "").trim() || null,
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
