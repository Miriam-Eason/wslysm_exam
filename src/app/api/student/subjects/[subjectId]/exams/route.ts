// GET /api/student/subjects/:subjectId/exams — 科目下任务列表（待完成 / 已完成或已截止）及自主刷题摘要
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  getStudentPracticeBanks,
  loadStudentVisibleExams,
  parseSubjectParam,
  UNCATEGORIZED_SUBJECT_COLOR,
  UNCATEGORIZED_SUBJECT_KEY,
  UNCATEGORIZED_SUBJECT_NAME,
} from "@/lib/student-practice";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ subjectId: string }> },
) {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const parsedSubject = parseSubjectParam((await params).subjectId);
  if (!parsedSubject.valid) {
    return fail("VALIDATION", "无效的科目标识");
  }

  let subjectMeta: {
    key: string;
    subjectId: number | null;
    name: string;
    color: string;
  };

  if (parsedSubject.isUncategorized) {
    subjectMeta = {
      key: UNCATEGORIZED_SUBJECT_KEY,
      subjectId: null,
      name: UNCATEGORIZED_SUBJECT_NAME,
      color: UNCATEGORIZED_SUBJECT_COLOR,
    };
  } else {
    const subjectRow = await prisma.subject.findUnique({
      where: { id: parsedSubject.subjectId! },
      select: { id: true, name: true, color: true },
    });
    if (!subjectRow) {
      return fail("NOT_FOUND", "科目不存在");
    }
    subjectMeta = {
      key: String(subjectRow.id),
      subjectId: subjectRow.id,
      name: subjectRow.name,
      color: subjectRow.color ?? UNCATEGORIZED_SUBJECT_COLOR,
    };
  }

  const sp = req.nextUrl.searchParams;
  const typeParam = sp.get("type")?.toUpperCase() ?? "ALL";
  const qParam = (sp.get("q") ?? "").trim().toLowerCase();

  const [exams, practiceBanks] = await Promise.all([
    loadStudentVisibleExams(studentId, parsedSubject.subjectId),
    getStudentPracticeBanks(studentId, parsedSubject.subjectId),
  ]);

  const filtered = exams.filter((e) => {
    if (typeParam === "EXAM" && e.type !== "EXAM") return false;
    if (typeParam === "PRACTICE" && e.type !== "PRACTICE") return false;
    if (qParam && !e.name.toLowerCase().includes(qParam)) return false;
    return true;
  });

  const todo = filtered
    .filter((e) => e.status === "NOT_STARTED" || e.status === "IN_PROGRESS")
    .sort((a, b) => {
      const da = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const history = filtered
    .filter((e) => e.status === "SUBMITTED" || e.status === "EXPIRED_MISSED")
    .sort((a, b) => {
      const ta = new Date(a.completedAt ?? a.deadline ?? a.createdAt).getTime();
      const tb = new Date(b.completedAt ?? b.deadline ?? b.createdAt).getTime();
      return tb - ta;
    });

  return ok({
    subject: subjectMeta,
    counts: {
      all: exams.length,
      exam: exams.filter((e) => e.type === "EXAM").length,
      practice: exams.filter((e) => e.type === "PRACTICE").length,
    },
    todo,
    history,
    practiceBanks,
    hasSelfPractice: practiceBanks.some((b) => b.questionCount > 0),
    practiceBankCount: practiceBanks.length,
    practiceQuestionCount: practiceBanks.reduce((s, b) => s + b.questionCount, 0),
  });
}
