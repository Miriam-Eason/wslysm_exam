// GET /api/student/subjects — 学生端首页聚合：科目卡片 + 48h 即将截止提醒 + 全部任务清单
import { prisma } from "@/lib/prisma";
import { ok } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  getStudentPracticeBanks,
  loadStudentVisibleExams,
  UNCATEGORIZED_SUBJECT_COLOR,
  UNCATEGORIZED_SUBJECT_KEY,
  UNCATEGORIZED_SUBJECT_NAME,
  type StudentExamSummaryItem,
} from "@/lib/student-practice";

type SubjectBucket = {
  key: string;
  subjectId: number | null;
  name: string;
  color: string;
  pendingCount: number;
  urgentCount: number;
  completedCount: number;
  expiredMissedCount: number;
  totalTaskCount: number;
  practiceBankCount: number;
  practiceQuestionCount: number;
  masteredQuestionCount: number;
  nextDeadlineMs: number | null;
  nextDeadline: string | null;
  nextTaskName: string | null;
};

export async function GET() {
  const g = await requireApiRole("student");
  if (g.error) return g.error;
  const studentId = g.userId;

  const [exams, practiceBanks] = await Promise.all([
    loadStudentVisibleExams(studentId),
    getStudentPracticeBanks(studentId),
  ]);

  const openBankIds = practiceBanks.map((b) => b.id);
  const bankSubjectKeyMap = new Map(practiceBanks.map((b) => [b.id, b.subjectKey]));

  const masteredRows =
    openBankIds.length > 0
      ? await prisma.studentQuestionProgress.findMany({
          where: {
            studentId,
            isMastered: true,
            question: { bankId: { in: openBankIds } },
          },
          select: {
            question: { select: { bankId: true } },
          },
        })
      : [];

  const masteredBySubject = new Map<string, number>();
  for (const row of masteredRows) {
    const key = bankSubjectKeyMap.get(row.question.bankId);
    if (!key) continue;
    masteredBySubject.set(key, (masteredBySubject.get(key) ?? 0) + 1);
  }

  const nowMs = Date.now();
  const urgentThresholdMs = nowMs + 48 * 3600 * 1000;
  const buckets = new Map<string, SubjectBucket>();

  const ensureBucket = (
    key: string,
    subjectId: number | null,
    name: string,
    color: string,
  ): SubjectBucket => {
    let b = buckets.get(key);
    if (!b) {
      b = {
        key,
        subjectId,
        name: name || UNCATEGORIZED_SUBJECT_NAME,
        color: color || UNCATEGORIZED_SUBJECT_COLOR,
        pendingCount: 0,
        urgentCount: 0,
        completedCount: 0,
        expiredMissedCount: 0,
        totalTaskCount: 0,
        practiceBankCount: 0,
        practiceQuestionCount: 0,
        masteredQuestionCount: masteredBySubject.get(key) ?? 0,
        nextDeadlineMs: null,
        nextDeadline: null,
        nextTaskName: null,
      };
      buckets.set(key, b);
    }
    return b;
  };

  const urgentTasks: Array<{
    id: number;
    name: string;
    type: "EXAM" | "PRACTICE";
    subjectKey: string;
    subjectName: string;
    subjectColor: string;
    deadline: string;
    hoursLeft: number;
    status: "NOT_STARTED" | "IN_PROGRESS";
  }> = [];

  for (const exam of exams) {
    const b = ensureBucket(
      exam.subjectKey,
      exam.subjectId,
      exam.subjectName,
      exam.subjectColor,
    );
    b.totalTaskCount += 1;

    if (exam.status === "NOT_STARTED" || exam.status === "IN_PROGRESS") {
      b.pendingCount += 1;
      if (exam.deadline) {
        const dMs = new Date(exam.deadline).getTime();
        if (dMs >= nowMs && dMs <= urgentThresholdMs) {
          b.urgentCount += 1;
          urgentTasks.push({
            id: exam.id,
            name: exam.name,
            type: exam.type,
            subjectKey: exam.subjectKey,
            subjectName: exam.subjectName,
            subjectColor: exam.subjectColor,
            deadline: exam.deadline,
            hoursLeft: Math.max(1, Math.ceil((dMs - nowMs) / 3600000)),
            status: exam.status,
          });
        }
        if (dMs >= nowMs && (b.nextDeadlineMs === null || dMs < b.nextDeadlineMs)) {
          b.nextDeadlineMs = dMs;
          b.nextDeadline = exam.deadline;
          b.nextTaskName = exam.name;
        }
      }
    } else if (exam.status === "SUBMITTED") {
      b.completedCount += 1;
    } else {
      b.expiredMissedCount += 1;
    }
  }

  for (const bank of practiceBanks) {
    const b = ensureBucket(
      bank.subjectKey,
      bank.subjectId,
      bank.subjectName,
      bank.subjectColor,
    );
    b.practiceBankCount += 1;
    b.practiceQuestionCount += bank.questionCount;
  }

  urgentTasks.sort(
    (a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
  );

  const isPending = (e: StudentExamSummaryItem) =>
    e.status === "NOT_STARTED" || e.status === "IN_PROGRESS";

  const allTasks = [...exams].sort((a, b) => {
    const pa = isPending(a) ? 0 : 1;
    const pb = isPending(b) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    if (pa === 0) {
      const da = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      if (da !== db) return da - db;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const subjects = Array.from(buckets.values())
    .sort((a, b) => {
      if ((b.pendingCount > 0 ? 1 : 0) !== (a.pendingCount > 0 ? 1 : 0)) {
        return b.pendingCount > 0 ? 1 : -1;
      }
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
      if (a.key === UNCATEGORIZED_SUBJECT_KEY && b.key !== UNCATEGORIZED_SUBJECT_KEY) return 1;
      if (b.key === UNCATEGORIZED_SUBJECT_KEY && a.key !== UNCATEGORIZED_SUBJECT_KEY) return -1;
      if (b.practiceQuestionCount !== a.practiceQuestionCount) {
        return b.practiceQuestionCount - a.practiceQuestionCount;
      }
      return a.name.localeCompare(b.name, "zh-CN");
    })
    .map((b) => ({
      key: b.key,
      subjectId: b.subjectId,
      name: b.name,
      color: b.color,
      pendingCount: b.pendingCount,
      urgentCount: b.urgentCount,
      completedCount: b.completedCount,
      expiredMissedCount: b.expiredMissedCount,
      totalTaskCount: b.totalTaskCount,
      practiceBankCount: b.practiceBankCount,
      practiceQuestionCount: b.practiceQuestionCount,
      masteredQuestionCount: b.masteredQuestionCount,
      nextDeadline: b.nextDeadline,
      nextTaskName: b.nextTaskName,
    }));

  return ok({
    subjects,
    urgentTasks,
    allTasks,
    summary: {
      pendingTotal: exams.filter(isPending).length,
      urgentTotal: urgentTasks.length,
      subjectTotal: subjects.length,
      practiceQuestionTotal: practiceBanks.reduce((s, b) => s + b.questionCount, 0),
    },
  });
}
