// 教师端「学情监控」聚合服务（服务端专用，统一 Asia/Shanghai UTC+8 口径）
import { prisma } from "@/lib/prisma";
import { loadClassForTeacher } from "@/lib/class-access";
import {
  UNCATEGORIZED_SUBJECT_COLOR,
  UNCATEGORIZED_SUBJECT_KEY,
  UNCATEGORIZED_SUBJECT_NAME,
  subjectKeyFromId,
} from "@/lib/student-practice";

const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_GAP_MS = 15 * 60 * 1000;

export type MonitorRangePreset = "today" | "yesterday" | "7d" | "30d" | "date";

export type MonitorRangeInfo = {
  range: MonitorRangePreset;
  date: string;
  startDate: string;
  endDate: string;
  label: string;
};

export type MonitorSubjectOption = {
  key: string;
  subjectId: number | null;
  name: string;
  color: string;
};

export type MonitorHourlyBucket = {
  hour: number;
  examAttemptCount: number;
  practiceAnswerCount: number;
  activeStudentCount: number;
};

export type MonitorStudentRow = {
  studentId: number;
  studentNo: string;
  name: string;
  active: boolean;
  totalStudySec: number;
  examStudySec: number;
  practiceStudySec: number;
  examAttemptCount: number;
  examSubmittedCount: number;
  avgExamScorePct: number | null;
  practiceCount: number;
  practiceCorrectCount: number;
  practiceAccuracy: number | null;
  lastActiveAt: string | null;
};

export type MonitorOverviewSummary = {
  totalStudents: number;
  activeStudents: number;
  inactiveStudents: number;
  activeRate: number;
  totalExamAttempts: number;
  totalExamSubmitted: number;
  totalPracticeAnswers: number;
  totalStudySec: number;
  avgStudySecPerActive: number;
  avgStudySecPerStudent: number;
  peakHour: { hour: number; label: string; activeStudentCount: number; totalActions: number } | null;
};

export type ClassMonitorOverview = {
  classInfo: { id: number; name: string };
  rangeInfo: MonitorRangeInfo;
  subjects: MonitorSubjectOption[];
  selectedSubjectKey: string;
  summary: MonitorOverviewSummary;
  hourlyDistribution: MonitorHourlyBucket[];
  students: MonitorStudentRow[];
};

export type TimelineExamEntry = {
  kind: "EXAM";
  id: string;
  attemptId: number;
  examId: number;
  examName: string;
  examType: "EXAM" | "PRACTICE";
  attemptNo: number;
  status: "IN_PROGRESS" | "SUBMITTED";
  subjectName: string;
  subjectColor: string;
  startedAt: string;
  endedAt: string;
  elapsedSec: number;
  score: number | null;
  maxScore: number;
};

export type TimelineSelfPracticeEntry = {
  kind: "SELF_PRACTICE";
  id: string;
  bankId: number;
  bankName: string;
  subjectName: string;
  subjectColor: string;
  startedAt: string;
  endedAt: string;
  questionCount: number;
  correctCount: number;
  accuracy: number;
  durationSec: number;
};

export type StudentTimelineEntry = TimelineExamEntry | TimelineSelfPracticeEntry;

export type StudentMonitorTimeline = {
  student: { id: number; studentNo: string; name: string; className: string };
  rangeInfo: MonitorRangeInfo;
  summary: {
    totalStudySec: number;
    examStudySec: number;
    practiceStudySec: number;
    examAttemptCount: number;
    examSubmittedCount: number;
    practiceCount: number;
    practiceCorrectCount: number;
    practiceAccuracy: number | null;
  };
  timeline: StudentTimelineEntry[];
};

type ScopedExam = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  maxScore: number;
};

type ScopedBank = {
  id: number;
  name: string;
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
};

export function toShanghaiDateStr(d: Date): string {
  return new Date(d.getTime() + SHANGHAI_OFFSET_MS).toISOString().slice(0, 10);
}

export function getShanghaiHour(d: Date): number {
  return (d.getUTCHours() + 8) % 24;
}

function shiftShanghaiDate(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  return new Date(base.getTime() + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

export function resolveMonitorRange(
  rangeRaw?: string | null,
  dateRaw?: string | null,
  now: Date = new Date(),
): MonitorRangeInfo & { startAt: Date; endAt: Date } {
  const todayStr = toShanghaiDateStr(now);
  const validDate = dateRaw && /^\d{4}-\d{2}-\d{2}$/.test(dateRaw.trim()) ? dateRaw.trim() : null;

  let range: MonitorRangePreset = "today";
  if (rangeRaw === "yesterday" || rangeRaw === "7d" || rangeRaw === "30d" || rangeRaw === "date") {
    range = rangeRaw;
  } else if (validDate && !rangeRaw) {
    range = "date";
  }

  let startDate = todayStr;
  let endDate = todayStr;
  let label = `今天（${todayStr}）`;

  if (range === "yesterday") {
    startDate = shiftShanghaiDate(todayStr, -1);
    endDate = startDate;
    label = `昨天（${startDate}）`;
  } else if (range === "7d") {
    startDate = shiftShanghaiDate(todayStr, -6);
    endDate = todayStr;
    label = `近 7 天（${startDate} 至 ${endDate}）`;
  } else if (range === "30d") {
    startDate = shiftShanghaiDate(todayStr, -29);
    endDate = todayStr;
    label = `近 30 天（${startDate} 至 ${endDate}）`;
  } else if (range === "date" && validDate) {
    startDate = validDate;
    endDate = validDate;
    label = validDate === todayStr ? `今天（${validDate}）` : validDate;
  } else {
    range = "today";
  }

  const startAt = new Date(`${startDate}T00:00:00.000+08:00`);
  const endAt = new Date(`${endDate}T23:59:59.999+08:00`);

  return {
    range,
    date: endDate,
    startDate,
    endDate,
    label,
    startAt,
    endAt,
  };
}

/**
 * 严格按当前教师数据范围加载班级课程上下文：
 * - 校验教师是否授课该班级
 * - 仅包含当前教师本人发布给该班的考试/练习
 * - 仅包含当前教师本人自建或已收藏同系部题库
 */
async function loadTeacherClassScope(teacherId: number, classId: number) {
  const cls = await loadClassForTeacher(classId, teacherId);
  if (!cls || !cls.teaches) return null;

  const teacher = await prisma.teacher.findUnique({
    where: { id: teacherId },
    select: { departmentId: true },
  });
  const deptId = teacher?.departmentId ?? null;

  const [exams, ownBanks, savedBankRows] = await Promise.all([
    prisma.exam.findMany({
      where: {
        createdBy: teacherId,
        deletedAt: null,
        classes: { some: { classId } },
      },
      select: {
        id: true,
        name: true,
        type: true,
        subjectId: true,
        subjectRef: { select: { id: true, name: true, color: true } },
        examQuestions: { select: { score: true } },
      },
    }),
    prisma.questionBank.findMany({
      where: { createdBy: teacherId },
      select: {
        id: true,
        name: true,
        subjectId: true,
        subjectRef: { select: { id: true, name: true, color: true } },
      },
    }),
    deptId !== null
      ? prisma.teacherSavedBank.findMany({
          where: {
            teacherId,
            bank: {
              visibility: "DEPARTMENT",
              departmentId: deptId,
              createdBy: { not: teacherId },
            },
          },
          select: {
            bank: {
              select: {
                id: true,
                name: true,
                subjectId: true,
                subjectRef: { select: { id: true, name: true, color: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const scopedExams: ScopedExam[] = exams.map((e) => ({
    id: e.id,
    name: e.name,
    type: e.type,
    subjectId: e.subjectId,
    subjectKey: subjectKeyFromId(e.subjectId),
    subjectName: e.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
    subjectColor: e.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
    maxScore: e.examQuestions.reduce((sum, q) => sum + q.score, 0),
  }));

  const bankMap = new Map<number, ScopedBank>();
  for (const b of ownBanks) {
    bankMap.set(b.id, {
      id: b.id,
      name: b.name,
      subjectId: b.subjectId,
      subjectKey: subjectKeyFromId(b.subjectId),
      subjectName: b.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
      subjectColor: b.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
    });
  }
  for (const row of savedBankRows) {
    if (!bankMap.has(row.bank.id)) {
      bankMap.set(row.bank.id, {
        id: row.bank.id,
        name: row.bank.name,
        subjectId: row.bank.subjectId,
        subjectKey: subjectKeyFromId(row.bank.subjectId),
        subjectName: row.bank.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
        subjectColor: row.bank.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
      });
    }
  }
  const scopedBanks = Array.from(bankMap.values());

  const subjectMap = new Map<string, MonitorSubjectOption>();
  for (const e of scopedExams) {
    if (!subjectMap.has(e.subjectKey)) {
      subjectMap.set(e.subjectKey, {
        key: e.subjectKey,
        subjectId: e.subjectId,
        name: e.subjectName,
        color: e.subjectColor,
      });
    }
  }
  for (const b of scopedBanks) {
    if (!subjectMap.has(b.subjectKey)) {
      subjectMap.set(b.subjectKey, {
        key: b.subjectKey,
        subjectId: b.subjectId,
        name: b.subjectName,
        color: b.subjectColor,
      });
    }
  }

  const subjects = Array.from(subjectMap.values()).sort((a, b) => {
    if (a.key === UNCATEGORIZED_SUBJECT_KEY) return 1;
    if (b.key === UNCATEGORIZED_SUBJECT_KEY) return -1;
    return a.name.localeCompare(b.name, "zh-CN");
  });

  return {
    classInfo: { id: cls.id, name: cls.name },
    scopedExams,
    scopedBanks,
    subjects,
  };
}

function filterScopeBySubject(
  scopedExams: ScopedExam[],
  scopedBanks: ScopedBank[],
  subjects: MonitorSubjectOption[],
  subjectKeyRaw?: string | null,
) {
  const trimmed = subjectKeyRaw?.trim() || "all";
  const selectedSubjectKey =
    trimmed !== "all" && subjects.some((s) => s.key === trimmed) ? trimmed : "all";

  if (selectedSubjectKey === "all") {
    return { selectedSubjectKey, exams: scopedExams, banks: scopedBanks };
  }

  return {
    selectedSubjectKey,
    exams: scopedExams.filter((e) => e.subjectKey === selectedSubjectKey),
    banks: scopedBanks.filter((b) => b.subjectKey === selectedSubjectKey),
  };
}

function buildAttemptWhere(examIds: number[], studentIds: number[], startAt: Date, endAt: Date) {
  return {
    examId: { in: examIds },
    studentId: { in: studentIds },
    OR: [
      { status: "SUBMITTED" as const, submittedAt: { gte: startAt, lte: endAt } },
      {
        status: "IN_PROGRESS" as const,
        OR: [
          { lastSavedAt: { gte: startAt, lte: endAt } },
          { lastSavedAt: null, startedAt: { gte: startAt, lte: endAt } },
        ],
      },
    ],
  };
}

export async function getClassMonitorOverview(
  teacherId: number,
  classId: number,
  options: { subjectKey?: string | null; range?: string | null; date?: string | null },
): Promise<ClassMonitorOverview | null> {
  const scope = await loadTeacherClassScope(teacherId, classId);
  if (!scope) return null;

  const { startAt, endAt, ...rangeInfo } = resolveMonitorRange(options.range, options.date);
  const { selectedSubjectKey, exams, banks } = filterScopeBySubject(
    scope.scopedExams,
    scope.scopedBanks,
    scope.subjects,
    options.subjectKey,
  );

  const enrollments = await prisma.enrollment.findMany({
    where: { classId, student: { deletedAt: null } },
    orderBy: { student: { studentNo: "asc" } },
    select: {
      studentId: true,
      student: { select: { id: true, studentNo: true, name: true } },
    },
  });
  const studentIds = enrollments.map((e) => e.studentId);
  const examIds = exams.map((e) => e.id);
  const bankIds = banks.map((b) => b.id);
  const examMap = new Map(exams.map((e) => [e.id, e]));

  const [attempts, practiceLogs] = await Promise.all([
    studentIds.length > 0 && examIds.length > 0
      ? prisma.attempt.findMany({
          where: buildAttemptWhere(examIds, studentIds, startAt, endAt),
          select: {
            id: true,
            examId: true,
            studentId: true,
            status: true,
            score: true,
            elapsedSec: true,
            startedAt: true,
            lastSavedAt: true,
            submittedAt: true,
          },
        })
      : Promise.resolve([]),
    studentIds.length > 0 && bankIds.length > 0
      ? prisma.selfPracticeLog.findMany({
          where: {
            bankId: { in: bankIds },
            studentId: { in: studentIds },
            createdAt: { gte: startAt, lte: endAt },
          },
          select: {
            studentId: true,
            isCorrect: true,
            durationSec: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  // 0-23 时柱状分桶（东八区）
  const hourlyBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    examAttemptCount: 0,
    practiceAnswerCount: 0,
    activeStudents: new Set<number>(),
  }));

  type StudentAcc = {
    examStudySec: number;
    practiceStudySec: number;
    examAttemptCount: number;
    examSubmittedCount: number;
    examPctSum: number;
    examPctCount: number;
    practiceCount: number;
    practiceCorrectCount: number;
    lastActiveMs: number | null;
  };
  const studentAccMap = new Map<number, StudentAcc>();
  for (const e of enrollments) {
    studentAccMap.set(e.studentId, {
      examStudySec: 0,
      practiceStudySec: 0,
      examAttemptCount: 0,
      examSubmittedCount: 0,
      examPctSum: 0,
      examPctCount: 0,
      practiceCount: 0,
      practiceCorrectCount: 0,
      lastActiveMs: null,
    });
  }

  for (const a of attempts) {
    const activityAt = a.submittedAt ?? a.lastSavedAt ?? a.startedAt;
    const hour = getShanghaiHour(activityAt);
    hourlyBuckets[hour].examAttemptCount += 1;
    hourlyBuckets[hour].activeStudents.add(a.studentId);

    const acc = studentAccMap.get(a.studentId);
    if (!acc) continue;
    acc.examAttemptCount += 1;
    acc.examStudySec += Math.max(0, a.elapsedSec);
    if (a.status === "SUBMITTED") {
      acc.examSubmittedCount += 1;
      const maxScore = examMap.get(a.examId)?.maxScore ?? 0;
      if (maxScore > 0 && a.score !== null) {
        acc.examPctSum += (a.score / maxScore) * 100;
        acc.examPctCount += 1;
      }
    }
    const ms = activityAt.getTime();
    if (acc.lastActiveMs === null || ms > acc.lastActiveMs) {
      acc.lastActiveMs = ms;
    }
  }

  for (const log of practiceLogs) {
    const hour = getShanghaiHour(log.createdAt);
    hourlyBuckets[hour].practiceAnswerCount += 1;
    hourlyBuckets[hour].activeStudents.add(log.studentId);

    const acc = studentAccMap.get(log.studentId);
    if (!acc) continue;
    acc.practiceCount += 1;
    if (log.isCorrect) acc.practiceCorrectCount += 1;
    acc.practiceStudySec += Math.max(0, log.durationSec);
    const ms = log.createdAt.getTime();
    if (acc.lastActiveMs === null || ms > acc.lastActiveMs) {
      acc.lastActiveMs = ms;
    }
  }

  const students: MonitorStudentRow[] = enrollments.map((e) => {
    const acc = studentAccMap.get(e.studentId)!;
    const totalStudySec = acc.examStudySec + acc.practiceStudySec;
    const active = acc.examAttemptCount > 0 || acc.practiceCount > 0;
    return {
      studentId: e.student.id,
      studentNo: e.student.studentNo,
      name: e.student.name,
      active,
      totalStudySec,
      examStudySec: acc.examStudySec,
      practiceStudySec: acc.practiceStudySec,
      examAttemptCount: acc.examAttemptCount,
      examSubmittedCount: acc.examSubmittedCount,
      avgExamScorePct:
        acc.examPctCount > 0 ? Math.round((acc.examPctSum / acc.examPctCount) * 10) / 10 : null,
      practiceCount: acc.practiceCount,
      practiceCorrectCount: acc.practiceCorrectCount,
      practiceAccuracy:
        acc.practiceCount > 0
          ? Math.round((acc.practiceCorrectCount / acc.practiceCount) * 1000) / 10
          : null,
      lastActiveAt: acc.lastActiveMs !== null ? new Date(acc.lastActiveMs).toISOString() : null,
    };
  });

  const hourlyDistribution: MonitorHourlyBucket[] = hourlyBuckets.map((b) => ({
    hour: b.hour,
    examAttemptCount: b.examAttemptCount,
    practiceAnswerCount: b.practiceAnswerCount,
    activeStudentCount: b.activeStudents.size,
  }));

  const totalStudents = students.length;
  const activeStudents = students.filter((s) => s.active).length;
  const totalStudySec = students.reduce((sum, s) => sum + s.totalStudySec, 0);
  const totalExamAttempts = students.reduce((sum, s) => sum + s.examAttemptCount, 0);
  const totalExamSubmitted = students.reduce((sum, s) => sum + s.examSubmittedCount, 0);
  const totalPracticeAnswers = students.reduce((sum, s) => sum + s.practiceCount, 0);

  let peakBucket: MonitorHourlyBucket | null = null;
  for (const b of hourlyDistribution) {
    const actions = b.examAttemptCount + b.practiceAnswerCount;
    if (actions === 0) continue;
    const peakActions = peakBucket
      ? peakBucket.examAttemptCount + peakBucket.practiceAnswerCount
      : -1;
    if (
      !peakBucket ||
      b.activeStudentCount > peakBucket.activeStudentCount ||
      (b.activeStudentCount === peakBucket.activeStudentCount && actions > peakActions)
    ) {
      peakBucket = b;
    }
  }

  return {
    classInfo: scope.classInfo,
    rangeInfo,
    subjects: scope.subjects,
    selectedSubjectKey,
    summary: {
      totalStudents,
      activeStudents,
      inactiveStudents: totalStudents - activeStudents,
      activeRate: totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 1000) / 10 : 0,
      totalExamAttempts,
      totalExamSubmitted,
      totalPracticeAnswers,
      totalStudySec,
      avgStudySecPerActive: activeStudents > 0 ? Math.round(totalStudySec / activeStudents) : 0,
      avgStudySecPerStudent: totalStudents > 0 ? Math.round(totalStudySec / totalStudents) : 0,
      peakHour: peakBucket
        ? {
            hour: peakBucket.hour,
            label: `${String(peakBucket.hour).padStart(2, "0")}:00-${String(
              (peakBucket.hour + 1) % 24,
            ).padStart(2, "0")}:00`,
            activeStudentCount: peakBucket.activeStudentCount,
            totalActions: peakBucket.examAttemptCount + peakBucket.practiceAnswerCount,
          }
        : null,
    },
    hourlyDistribution,
    students,
  };
}

export async function getStudentMonitorTimeline(
  teacherId: number,
  classId: number,
  studentId: number,
  options: { subjectKey?: string | null; range?: string | null; date?: string | null },
): Promise<StudentMonitorTimeline | null> {
  const scope = await loadTeacherClassScope(teacherId, classId);
  if (!scope) return null;

  const enrollment = await prisma.enrollment.findFirst({
    where: { classId, studentId, student: { deletedAt: null } },
    select: {
      student: { select: { id: true, studentNo: true, name: true } },
    },
  });
  if (!enrollment) return null;

  const { startAt, endAt, ...rangeInfo } = resolveMonitorRange(options.range, options.date);
  const { exams, banks } = filterScopeBySubject(
    scope.scopedExams,
    scope.scopedBanks,
    scope.subjects,
    options.subjectKey,
  );
  const examIds = exams.map((e) => e.id);
  const bankIds = banks.map((b) => b.id);
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const bankMap = new Map(banks.map((b) => [b.id, b]));

  const [attempts, practiceLogs] = await Promise.all([
    examIds.length > 0
      ? prisma.attempt.findMany({
          where: buildAttemptWhere(examIds, [studentId], startAt, endAt),
          orderBy: { startedAt: "asc" },
          select: {
            id: true,
            examId: true,
            attemptNo: true,
            status: true,
            score: true,
            elapsedSec: true,
            startedAt: true,
            lastSavedAt: true,
            submittedAt: true,
          },
        })
      : Promise.resolve([]),
    bankIds.length > 0
      ? prisma.selfPracticeLog.findMany({
          where: {
            bankId: { in: bankIds },
            studentId,
            createdAt: { gte: startAt, lte: endAt },
          },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            bankId: true,
            isCorrect: true,
            durationSec: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const examEntries: TimelineExamEntry[] = attempts.map((a) => {
    const meta = examMap.get(a.examId)!;
    const ended = a.submittedAt ?? a.lastSavedAt ?? a.startedAt;
    return {
      kind: "EXAM",
      id: `exam-${a.id}`,
      attemptId: a.id,
      examId: a.examId,
      examName: meta.name,
      examType: meta.type,
      attemptNo: a.attemptNo,
      status: a.status,
      subjectName: meta.subjectName,
      subjectColor: meta.subjectColor,
      startedAt: a.startedAt.toISOString(),
      endedAt: ended.toISOString(),
      elapsedSec: Math.max(0, a.elapsedSec),
      score: a.score,
      maxScore: meta.maxScore,
    };
  });

  // 自主刷题：同题库相邻答题间隔 ≤ 15 分钟聚合成一次刷题批次
  type RawPracticeSession = {
    bankId: number;
    firstAt: Date;
    lastAt: Date;
    questionCount: number;
    correctCount: number;
    durationSec: number;
  };
  const practiceSessions: RawPracticeSession[] = [];
  for (const log of practiceLogs) {
    const lastSession = practiceSessions[practiceSessions.length - 1];
    if (
      lastSession &&
      lastSession.bankId === log.bankId &&
      log.createdAt.getTime() - lastSession.lastAt.getTime() <= SESSION_GAP_MS
    ) {
      lastSession.lastAt = log.createdAt;
      lastSession.questionCount += 1;
      if (log.isCorrect) lastSession.correctCount += 1;
      lastSession.durationSec += Math.max(0, log.durationSec);
    } else {
      practiceSessions.push({
        bankId: log.bankId,
        firstAt: log.createdAt,
        lastAt: log.createdAt,
        questionCount: 1,
        correctCount: log.isCorrect ? 1 : 0,
        durationSec: Math.max(0, log.durationSec),
      });
    }
  }

  const practiceEntries: TimelineSelfPracticeEntry[] = practiceSessions.map((s, idx) => {
    const bank = bankMap.get(s.bankId);
    const estimatedStartMs =
      s.firstAt.getTime() === s.lastAt.getTime()
        ? s.firstAt.getTime() - s.durationSec * 1000
        : s.firstAt.getTime();
    return {
      kind: "SELF_PRACTICE",
      id: `practice-${s.bankId}-${idx}-${s.lastAt.getTime()}`,
      bankId: s.bankId,
      bankName: bank?.name ?? "已删除题库",
      subjectName: bank?.subjectName ?? UNCATEGORIZED_SUBJECT_NAME,
      subjectColor: bank?.subjectColor ?? UNCATEGORIZED_SUBJECT_COLOR,
      startedAt: new Date(estimatedStartMs).toISOString(),
      endedAt: s.lastAt.toISOString(),
      questionCount: s.questionCount,
      correctCount: s.correctCount,
      accuracy:
        s.questionCount > 0 ? Math.round((s.correctCount / s.questionCount) * 1000) / 10 : 0,
      durationSec: s.durationSec,
    };
  });

  const timeline: StudentTimelineEntry[] = [...examEntries, ...practiceEntries].sort(
    (a, b) => new Date(b.endedAt).getTime() - new Date(a.endedAt).getTime(),
  );

  const examStudySec = examEntries.reduce((sum, e) => sum + e.elapsedSec, 0);
  const practiceStudySec = practiceEntries.reduce((sum, p) => sum + p.durationSec, 0);
  const practiceCount = practiceEntries.reduce((sum, p) => sum + p.questionCount, 0);
  const practiceCorrectCount = practiceEntries.reduce((sum, p) => sum + p.correctCount, 0);

  return {
    student: {
      id: enrollment.student.id,
      studentNo: enrollment.student.studentNo,
      name: enrollment.student.name,
      className: scope.classInfo.name,
    },
    rangeInfo,
    summary: {
      totalStudySec: examStudySec + practiceStudySec,
      examStudySec,
      practiceStudySec,
      examAttemptCount: examEntries.length,
      examSubmittedCount: examEntries.filter((e) => e.status === "SUBMITTED").length,
      practiceCount,
      practiceCorrectCount,
      practiceAccuracy:
        practiceCount > 0 ? Math.round((practiceCorrectCount / practiceCount) * 1000) / 10 : null,
    },
    timeline,
  };
}
