// GET /api/student/wrong-questions — 错题本列表（按考试分组，含科目与掌握状态筛选）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  parseSubjectParam,
  subjectKeyFromId,
  UNCATEGORIZED_SUBJECT_COLOR,
  UNCATEGORIZED_SUBJECT_NAME,
} from "@/lib/student-practice";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const sp = req.nextUrl.searchParams;
  const subjectParam = sp.get("subjectId");
  const statusParam = sp.get("status") ?? "all"; // all | pending | mastered

  let parsedSubjectFilter: { subjectId: number | null } | undefined;
  if (subjectParam && subjectParam !== "all") {
    const parsed = parseSubjectParam(subjectParam);
    if (!parsed.valid) {
      return fail("VALIDATION", "无效的 subjectId 参数");
    }
    parsedSubjectFilter = { subjectId: parsed.subjectId };
  }

  const wrongQuestions = await prisma.wrongQuestion.findMany({
    where: {
      studentId,
      ...(statusParam === "mastered"
        ? { lastResult: true }
        : statusParam === "pending"
          ? { OR: [{ lastResult: null }, { lastResult: false }] }
          : {}),
      ...(parsedSubjectFilter !== undefined
        ? {
            examQuestion: {
              exam: { subjectId: parsedSubjectFilter.subjectId },
            },
          }
        : {}),
    },
    include: {
      examQuestion: {
        select: {
          id: true,
          examId: true,
          type: true,
          stem: true,
          options: true,
          answer: true,
          analysis: true,
          score: true,
          exam: {
            select: {
              id: true,
              name: true,
              subjectId: true,
              subjectRef: { select: { id: true, name: true, color: true } },
            },
          },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  // Group by examId
  const groupMap = new Map<
    number,
    {
      examId: number;
      examName: string;
      subjectId: number | null;
      subjectKey: string;
      subjectName: string;
      subjectColor: string;
      questions: {
        wrongQuestionId: number;
        examQuestionId: number;
        type: string;
        stem: string;
        options: unknown;
        answer: unknown;
        analysis: string | null;
        score: number;
        redoCount: number;
        lastResult: boolean | null;
      }[];
    }
  >();

  for (const wq of wrongQuestions) {
    const eq = wq.examQuestion;
    const exam = eq.exam;
    if (!groupMap.has(eq.examId)) {
      groupMap.set(eq.examId, {
        examId: eq.examId,
        examName: exam.name,
        subjectId: exam.subjectId,
        subjectKey: subjectKeyFromId(exam.subjectId),
        subjectName: exam.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
        subjectColor: exam.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
        questions: [],
      });
    }
    groupMap.get(eq.examId)!.questions.push({
      wrongQuestionId: wq.id,
      examQuestionId: eq.id,
      type: eq.type,
      stem: eq.stem,
      options: eq.options,
      answer: eq.answer,
      analysis: eq.analysis,
      score: eq.score,
      redoCount: wq.redoCount,
      lastResult: wq.lastResult,
    });
  }

  return ok(Array.from(groupMap.values()));
}
