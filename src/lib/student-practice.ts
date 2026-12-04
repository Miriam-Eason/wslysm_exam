// 学生端科目聚合、考试状态计算与自主刷题题库权限聚合（服务端专用）
import { prisma } from "@/lib/prisma";

export const UNCATEGORIZED_SUBJECT_KEY = "uncategorized";
export const UNCATEGORIZED_SUBJECT_NAME = "未归类";
export const UNCATEGORIZED_SUBJECT_COLOR = "#6b7280";
export const UNSET_UNIT_KEY = "__UNSET__";

export type StudentExamStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "EXPIRED_MISSED";

export type StudentExamSummaryItem = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  questionCount: number;
  deadline: string | null;
  closedAt: string | null;
  isManuallyClosed: boolean;
  hasInProgressDraft: boolean;
  isExpired: boolean;
  timeLimitSec: number | null;
  allowRepeat: boolean;
  repeatLimit: number | null;
  status: StudentExamStatus;
  inProgressAttemptId: number | null;
  submittedCount: number;
  canRepeat: boolean;
  canViewResult: boolean;
  remaining: number | null;
  latestScore: number | null;
  latestAttemptId: number | null;
  completedAt: string | null;
  createdAt: string;
};

export type StudentPracticeBank = {
  id: number;
  name: string;
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  questionCount: number;
  teacherName: string;
};

export function subjectKeyFromId(subjectId: number | null | undefined): string {
  return subjectId === null || subjectId === undefined
    ? UNCATEGORIZED_SUBJECT_KEY
    : String(subjectId);
}

export function parseSubjectParam(
  raw: string | null | undefined,
): { valid: true; subjectId: number | null; isUncategorized: boolean; key: string } | { valid: false } {
  const val = (raw ?? "").trim();
  if (!val) return { valid: false };
  if (val === UNCATEGORIZED_SUBJECT_KEY) {
    return {
      valid: true,
      subjectId: null,
      isUncategorized: true,
      key: UNCATEGORIZED_SUBJECT_KEY,
    };
  }
  if (/^\d+$/.test(val)) {
    const id = Number(val);
    if (Number.isInteger(id) && id > 0) {
      return { valid: true, subjectId: id, isUncategorized: false, key: String(id) };
    }
  }
  return { valid: false };
}

export function mapExamForStudent(
  e: {
    id: number;
    name: string;
    type: "EXAM" | "PRACTICE";
    subjectId: number | null;
    subjectRef: { id: number; name: string; color: string | null } | null;
    deadline: Date | null;
    closedAt: Date | null;
    timeLimitSec: number | null;
    allowRepeat: boolean;
    repeatLimit: number | null;
    createdAt: Date;
    _count: { examQuestions: number };
    attempts: Array<{
      id: number;
      status: "IN_PROGRESS" | "SUBMITTED";
      score: number | null;
      attemptNo: number;
      startedAt: Date;
      submittedAt: Date | null;
    }>;
  },
  now: Date = new Date(),
): StudentExamSummaryItem {
  const isManuallyClosed = Boolean(e.closedAt);
  const isDeadlineExpired = Boolean(e.deadline && e.deadline <= now);
  const isExpired = isManuallyClosed || isDeadlineExpired;
  const inProgress = e.attempts.find((a) => a.status === "IN_PROGRESS");
  const submitted = e.attempts.filter((a) => a.status === "SUBMITTED");
  const submittedCount = submitted.length;
  const latestSubmitted = submitted[0] ?? null;

  let status: StudentExamStatus;
  if (isExpired) {
    status = submittedCount > 0 ? "SUBMITTED" : "EXPIRED_MISSED";
  } else if (inProgress) {
    status = "IN_PROGRESS";
  } else if (submittedCount > 0) {
    status = "SUBMITTED";
  } else {
    status = "NOT_STARTED";
  }

  const canRepeat =
    !isExpired &&
    e.allowRepeat &&
    (e.repeatLimit === null || submittedCount < e.repeatLimit);
  const remaining =
    e.allowRepeat && e.repeatLimit !== null
      ? Math.max(0, e.repeatLimit - submittedCount)
      : null;

  return {
    id: e.id,
    name: e.name,
    type: e.type,
    subjectId: e.subjectId,
    subjectKey: subjectKeyFromId(e.subjectId),
    subjectName: e.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
    subjectColor: e.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
    questionCount: e._count.examQuestions,
    deadline: e.deadline ? e.deadline.toISOString() : null,
    closedAt: e.closedAt ? e.closedAt.toISOString() : null,
    isManuallyClosed,
    hasInProgressDraft: Boolean(inProgress),
    isExpired,
    timeLimitSec: e.timeLimitSec,
    allowRepeat: e.allowRepeat,
    repeatLimit: e.repeatLimit,
    status,
    inProgressAttemptId: isExpired ? null : (inProgress?.id ?? null),
    submittedCount,
    canRepeat,
    canViewResult: submittedCount > 0 && latestSubmitted !== null,
    remaining,
    latestScore: latestSubmitted?.score ?? null,
    latestAttemptId: latestSubmitted?.id ?? null,
    completedAt: latestSubmitted?.submittedAt
      ? latestSubmitted.submittedAt.toISOString()
      : null,
    createdAt: e.createdAt.toISOString(),
  };
}

export async function loadStudentVisibleExams(studentId: number, subjectIdFilter?: number | null) {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    select: { classId: true },
  });
  const classIds = enrollments.map((e) => e.classId);
  if (classIds.length === 0) return [] as StudentExamSummaryItem[];

  const examClasses = await prisma.examClass.findMany({
    where: { classId: { in: classIds } },
    select: { examId: true },
  });
  const examIds = [...new Set(examClasses.map((ec) => ec.examId))];
  if (examIds.length === 0) return [] as StudentExamSummaryItem[];

  const exams = await prisma.exam.findMany({
    where: {
      id: { in: examIds },
      deletedAt: null,
      ...(subjectIdFilter !== undefined ? { subjectId: subjectIdFilter } : {}),
    },
    include: {
      subjectRef: { select: { id: true, name: true, color: true } },
      _count: { select: { examQuestions: true } },
      attempts: {
        where: { studentId },
        orderBy: { attemptNo: "desc" },
        select: {
          id: true,
          status: true,
          score: true,
          attemptNo: true,
          startedAt: true,
          submittedAt: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const now = new Date();
  return exams.map((e) => mapExamForStudent(e, now));
}

async function getStudentClassTeachers(studentId: number) {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    select: {
      class: {
        select: {
          teachers: {
            select: {
              teacherId: true,
              teacher: { select: { id: true, departmentId: true } },
            },
          },
        },
      },
    },
  });

  const teacherMap = new Map<number, { id: number; departmentId: number | null }>();
  for (const e of enrollments) {
    for (const ct of e.class.teachers) {
      teacherMap.set(ct.teacherId, ct.teacher);
    }
  }
  return {
    teacherIds: [...teacherMap.keys()],
    teacherMap,
  };
}

/**
 * 聚合学生可见且开启了“自主刷题”的题库：
 * 路径 = Student -> Enrollment -> Class -> ClassTeacher -> (自有 ∪ 已收藏且仍有读权限的共享题库) 且 allowSelfPractice = true
 */
export async function getStudentPracticeBanks(
  studentId: number,
  subjectIdFilter?: number | null,
): Promise<StudentPracticeBank[]> {
  const { teacherIds, teacherMap } = await getStudentClassTeachers(studentId);
  if (teacherIds.length === 0) return [];

  const bankSelect = {
    id: true,
    name: true,
    subjectId: true,
    departmentId: true,
    subjectRef: { select: { id: true, name: true, color: true } },
    teacher: { select: { name: true } },
    members: {
      where: { teacherId: { in: teacherIds } },
      select: { teacherId: true },
    },
    departmentShares: {
      select: { departmentId: true },
    },
    _count: { select: { questions: true } },
  } as const;

  const subjectWhere = subjectIdFilter !== undefined ? { subjectId: subjectIdFilter } : {};

  const [ownBanks, savedRows] = await Promise.all([
    prisma.questionBank.findMany({
      where: {
        createdBy: { in: teacherIds },
        allowSelfPractice: true,
        ...subjectWhere,
      },
      select: bankSelect,
    }),
    prisma.teacherSavedBank.findMany({
      where: {
        teacherId: { in: teacherIds },
        bank: {
          allowSelfPractice: true,
          ...subjectWhere,
        },
      },
      select: {
        teacherId: true,
        bank: { select: bankSelect },
      },
    }),
  ]);

  const byId = new Map<number, StudentPracticeBank>();
  const pushBank = (b: {
    id: number;
    name: string;
    subjectId: number | null;
    subjectRef: { id: number; name: string; color: string | null } | null;
    teacher: { name: string };
    _count: { questions: number };
  }) => {
    if (byId.has(b.id)) return;
    byId.set(b.id, {
      id: b.id,
      name: b.name,
      subjectId: b.subjectId,
      subjectKey: subjectKeyFromId(b.subjectId),
      subjectName: b.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
      subjectColor: b.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
      questionCount: b._count.questions,
      teacherName: b.teacher.name,
    });
  };

  for (const b of ownBanks) {
    pushBank(b);
  }
  for (const row of savedRows) {
    const t = teacherMap.get(row.teacherId);
    const isDirectMember = row.bank.members.some((m) => m.teacherId === row.teacherId);
    const isDeptShared =
      t !== undefined &&
      t.departmentId !== null &&
      row.bank.departmentShares.some((ds) => ds.departmentId === t.departmentId);
    if (isDirectMember || isDeptShared) {
      pushBank(row.bank);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => b.questionCount - a.questionCount || a.id - b.id,
  );
}

/**
 * 校验学生是否有权自主刷某题库
 */
export async function canStudentPracticeBank(
  studentId: number,
  bankId: number,
): Promise<{ id: number; subjectId: number | null } | null> {
  const { teacherIds, teacherMap } = await getStudentClassTeachers(studentId);
  if (teacherIds.length === 0) return null;

  const bank = await prisma.questionBank.findFirst({
    where: { id: bankId, allowSelfPractice: true },
    select: {
      id: true,
      subjectId: true,
      createdBy: true,
      members: {
        where: { teacherId: { in: teacherIds } },
        select: { teacherId: true },
      },
      departmentShares: {
        select: { departmentId: true },
      },
    },
  });
  if (!bank) return null;

  if (teacherIds.includes(bank.createdBy)) {
    return { id: bank.id, subjectId: bank.subjectId };
  }

  const memberTeacherIds = new Set(bank.members.map((m) => m.teacherId));
  const sharedDeptIds = new Set(bank.departmentShares.map((d) => d.departmentId));
  const eligibleTeacherIds = teacherIds.filter((tid) => {
    if (memberTeacherIds.has(tid)) return true;
    const deptId = teacherMap.get(tid)?.departmentId ?? null;
    return deptId !== null && sharedDeptIds.has(deptId);
  });

  if (eligibleTeacherIds.length === 0) return null;

  const saved = await prisma.teacherSavedBank.findFirst({
    where: {
      bankId: bank.id,
      teacherId: { in: eligibleTeacherIds },
    },
    select: { teacherId: true },
  });
  if (saved) return { id: bank.id, subjectId: bank.subjectId };

  return null;
}
