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

export const MAX_MONITOR_CUSTOM_RANGE_DAYS = 365;

export type MonitorRangePreset = "today" | "yesterday" | "7d" | "30d" | "custom";
export type StudentTimelineRangePreset = MonitorRangePreset | "all";

export type MonitorRangeInput = {
  range?: string | null;
  date?: string | null;
  startDate?: string | null;
  endDate?: string | null;
};

export type MonitorRangeInfo = {
  range: MonitorRangePreset;
  date: string;
  startDate: string;
  endDate: string;
  days: number;
  label: string;
};

export type StudentTimelineRangeInfo = Omit<MonitorRangeInfo, "range"> & {
  range: StudentTimelineRangePreset;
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

export type MonitorParticipationType = "both" | "exam_only" | "practice_only" | "inactive";

export type MonitorComparison = {
  previousLabel: string;
  activeRateDeltaPct: number | null;
  totalActionsDeltaPct: number | null;
  totalStudySecDeltaPct: number | null;
  overallAccuracyDeltaPct: number | null;
};

export type MonitorParticipationBucket = {
  key: MonitorParticipationType;
  label: string;
  count: number;
};

export type MonitorDailyTrendPoint = {
  date: string;
  label: string;
  activeStudentCount: number;
  totalActions: number;
  examAttemptCount: number;
  practiceAnswerCount: number;
};

export type MonitorHeatmapDay = {
  date: string;
  activeStudentCount: number;
  totalActions: number;
  examAttemptCount: number;
  practiceAnswerCount: number;
};

export type ClassMonitorHeatmap = {
  classId: number;
  selectedSubjectKey: string;
  startDate: string;
  endDate: string;
  days: MonitorHeatmapDay[];
};

export type MonitorStudentRow = {
  studentId: number;
  studentNo: string;
  name: string;
  active: boolean;
  participationType: MonitorParticipationType;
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
  avgExamScorePct: number | null;
  practiceAccuracyPct: number | null;
  overallAccuracyPct: number | null;
  comparison: MonitorComparison;
  peakHour: { hour: number; label: string; activeStudentCount: number; totalActions: number } | null;
};

export type ClassMonitorOverview = {
  classInfo: { id: number; name: string };
  rangeInfo: MonitorRangeInfo;
  subjects: MonitorSubjectOption[];
  selectedSubjectKey: string;
  summary: MonitorOverviewSummary;
  participationBuckets: MonitorParticipationBucket[];
  dailyTrend: MonitorDailyTrendPoint[];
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
  rangeInfo: StudentTimelineRangeInfo;
  subjects: MonitorSubjectOption[];
  selectedSubjectKey: string;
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

export function parseStrictDateStr(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10) === trimmed ? trimmed : null;
}

export function diffShanghaiDays(startDate: string, endDate: string): number {
  return Math.round(
    (Date.parse(`${endDate}T00:00:00.000Z`) - Date.parse(`${startDate}T00:00:00.000Z`)) / DAY_MS,
  );
}

const VALID_MONITOR_RANGES = new Set(["today", "yesterday", "7d", "30d", "custom", "date"]);

export function validateMonitorRangeQuery(
  input: MonitorRangeInput,
  options?: { allowAll?: boolean },
): string | null {
  const rawRange = input.range?.trim() ?? "";
  if (rawRange) {
    const allowed = VALID_MONITOR_RANGES.has(rawRange) || (options?.allowAll && rawRange === "all");
    if (!allowed) {
      return "无效的统计周期参数";
    }
  }

  const rawStart = input.startDate?.trim() ?? "";
  const rawEnd = input.endDate?.trim() ?? "";
  const rawDate = input.date?.trim() ?? "";

  const validStart = rawStart ? parseStrictDateStr(rawStart) : null;
  if (rawStart && !validStart) {
    return "开始日期格式无效，应为 YYYY-MM-DD";
  }

  const validEnd = rawEnd ? parseStrictDateStr(rawEnd) : null;
  if (rawEnd && !validEnd) {
    return "结束日期格式无效，应为 YYYY-MM-DD";
  }

  const validDate = rawDate ? parseStrictDateStr(rawDate) : null;
  if (rawDate && !validDate) {
    return "日期格式无效，应为 YYYY-MM-DD";
  }

  if (rawRange === "custom" && !validStart && !validEnd && !validDate) {
    return "自定义周期请提供开始日期和结束日期";
  }

  if (validStart && validEnd) {
    if (validStart > validEnd) {
      return "开始日期不能晚于结束日期";
    }
    const spanDays = diffShanghaiDays(validStart, validEnd) + 1;
    if (spanDays > MAX_MONITOR_CUSTOM_RANGE_DAYS) {
      return `自定义日期范围不能超过 ${MAX_MONITOR_CUSTOM_RANGE_DAYS} 天`;
    }
  }

  return null;
}

export function resolveMonitorRange(
  input: MonitorRangeInput = {},
  now: Date = new Date(),
): MonitorRangeInfo & { startAt: Date; endAt: Date } {
  const todayStr = toShanghaiDateStr(now);
  const yesterdayStr = shiftShanghaiDate(todayStr, -1);
  const rangeRaw = input.range?.trim() ?? "";
  const validStart = parseStrictDateStr(input.startDate);
  const validEnd = parseStrictDateStr(input.endDate);
  const validDate = parseStrictDateStr(input.date);

  let range: MonitorRangePreset = "today";
  if (rangeRaw === "yesterday" || rangeRaw === "7d" || rangeRaw === "30d") {
    range = rangeRaw;
  } else if (rangeRaw === "custom" || rangeRaw === "date") {
    range = "custom";
  } else if (!rangeRaw && (validStart || validEnd || validDate)) {
    range = "custom";
  }

  let startDate = todayStr;
  let endDate = todayStr;
  let days = 1;
  let label = `今天（${todayStr}）`;

  if (range === "yesterday") {
    startDate = yesterdayStr;
    endDate = yesterdayStr;
    days = 1;
    label = `昨天（${startDate}）`;
  } else if (range === "7d") {
    startDate = shiftShanghaiDate(todayStr, -6);
    endDate = todayStr;
    days = 7;
    label = `近 7 天（${startDate} 至 ${endDate}）`;
  } else if (range === "30d") {
    startDate = shiftShanghaiDate(todayStr, -29);
    endDate = todayStr;
    days = 30;
    label = `近 30 天（${startDate} 至 ${endDate}）`;
  } else if (range === "custom" && (validStart || validEnd || validDate)) {
    startDate = validStart ?? validDate ?? validEnd!;
    endDate = validEnd ?? validDate ?? validStart!;
    if (startDate > endDate) {
      [startDate, endDate] = [endDate, startDate];
    }
    const span = diffShanghaiDays(startDate, endDate) + 1;
    if (span > MAX_MONITOR_CUSTOM_RANGE_DAYS) {
      startDate = shiftShanghaiDate(endDate, -(MAX_MONITOR_CUSTOM_RANGE_DAYS - 1));
    }
    days = diffShanghaiDays(startDate, endDate) + 1;
    if (days === 1) {
      label =
        startDate === todayStr
          ? `今天（${startDate}）`
          : startDate === yesterdayStr
            ? `昨天（${startDate}）`
            : startDate;
    } else {
      label = `${startDate} 至 ${endDate}（${days} 天）`;
    }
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
    days,
    label,
    startAt,
    endAt,
  };
}

async function loadExamMaxScoreMap(examIds: number[]): Promise<Map<number, number>> {
  if (examIds.length === 0) return new Map();
  const rows = await prisma.examQuestion.groupBy({
    by: ["examId"],
    where: { examId: { in: examIds } },
    _sum: { score: true },
  });
  return new Map(rows.map((r) => [r.examId, r._sum.score ?? 0]));
}

/**
 * 严格按当前教师数据范围加载班级课程上下文：
 * - 校验教师是否授课该班级
 * - 仅包含当前教师本人发布给该班的考试/练习
 * - 仅包含当前教师本人自建或已收藏同系部题库
 */
async function loadTeacherClassScope(
  teacherId: number,
  classId: number,
  options?: { departmentId?: number | null },
) {
  const [cls, teacher] = await Promise.all([
    loadClassForTeacher(classId, teacherId),
    options?.departmentId !== undefined
      ? Promise.resolve({ departmentId: options.departmentId })
      : prisma.teacher.findUnique({
          where: { id: teacherId },
          select: { departmentId: true },
        }),
  ]);
  if (!cls || !cls.teaches) return null;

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
    prisma.teacherSavedBank.findMany({
      where: {
        teacherId,
        bank: {
          createdBy: { not: teacherId },
          OR: [
            { members: { some: { teacherId } } },
            ...(deptId !== null
              ? [{ departmentShares: { some: { departmentId: deptId } } }]
              : []),
          ],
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
    }),
  ]);

  const scopedExams: ScopedExam[] = exams.map((e) => ({
    id: e.id,
    name: e.name,
    type: e.type,
    subjectId: e.subjectId,
    subjectKey: subjectKeyFromId(e.subjectId),
    subjectName: e.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
    subjectColor: e.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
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

function resolvePreviousPeriod(rangeInfo: MonitorRangeInfo): {
  label: string;
  startAt: Date;
  endAt: Date;
} {
  const spanDays = Math.max(1, rangeInfo.days);
  let label = "较前一日";
  if (rangeInfo.range === "today") {
    label = "较昨日";
  } else if (rangeInfo.range === "yesterday") {
    label = "较前日";
  } else if (rangeInfo.range === "7d") {
    label = "较前 7 天";
  } else if (rangeInfo.range === "30d") {
    label = "较前 30 天";
  } else if (spanDays > 1) {
    label = `较前 ${spanDays} 天`;
  }

  const prevEndDate = shiftShanghaiDate(rangeInfo.startDate, -1);
  const prevStartDate = shiftShanghaiDate(rangeInfo.startDate, -spanDays);
  return {
    label,
    startAt: new Date(`${prevStartDate}T00:00:00.000+08:00`),
    endAt: new Date(`${prevEndDate}T23:59:59.999+08:00`),
  };
}

function computeOverallAccuracy(
  avgExamScorePct: number | null,
  practiceAccuracyPct: number | null,
): number | null {
  if (avgExamScorePct !== null && practiceAccuracyPct !== null) {
    return Math.round(((avgExamScorePct + practiceAccuracyPct) / 2) * 10) / 10;
  }
  return avgExamScorePct ?? practiceAccuracyPct ?? null;
}

function roundDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function resolveParticipationType(examAttemptCount: number, practiceCount: number): MonitorParticipationType {
  if (examAttemptCount > 0 && practiceCount > 0) return "both";
  if (examAttemptCount > 0) return "exam_only";
  if (practiceCount > 0) return "practice_only";
  return "inactive";
}

export async function getClassMonitorOverview(
  teacherId: number,
  classId: number,
  options: {
    subjectKey?: string | null;
    range?: string | null;
    date?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    departmentId?: number | null;
  },
): Promise<ClassMonitorOverview | null> {
  const [scope, enrollments] = await Promise.all([
    loadTeacherClassScope(teacherId, classId, { departmentId: options.departmentId }),
    prisma.enrollment.findMany({
      where: { classId, student: { deletedAt: null } },
      orderBy: { student: { studentNo: "asc" } },
      select: {
        studentId: true,
        student: { select: { id: true, studentNo: true, name: true } },
      },
    }),
  ]);
  if (!scope) return null;

  const { startAt, endAt, ...rangeInfo } = resolveMonitorRange({
    range: options.range,
    date: options.date,
    startDate: options.startDate,
    endDate: options.endDate,
  });
  const { selectedSubjectKey, exams, banks } = filterScopeBySubject(
    scope.scopedExams,
    scope.scopedBanks,
    scope.subjects,
    options.subjectKey,
  );

  const studentIds = enrollments.map((e) => e.studentId);
  const examIds = exams.map((e) => e.id);
  const bankIds = banks.map((b) => b.id);

  const prevPeriod = resolvePreviousPeriod(rangeInfo);
  let trendSpanDays = 14;
  let trendStartDate = shiftShanghaiDate(rangeInfo.endDate, -(trendSpanDays - 1));
  if (rangeInfo.range === "custom" && rangeInfo.days >= 2) {
    trendSpanDays = rangeInfo.days;
    trendStartDate = rangeInfo.startDate;
  } else if (rangeInfo.range === "30d") {
    trendSpanDays = 30;
    trendStartDate = rangeInfo.startDate;
  }
  const trendStartAt = new Date(`${trendStartDate}T00:00:00.000+08:00`);

  let minWindowStartAt = startAt;
  if (prevPeriod.startAt < minWindowStartAt) minWindowStartAt = prevPeriod.startAt;
  if (trendStartAt < minWindowStartAt) minWindowStartAt = trendStartAt;

  const hasExams = studentIds.length > 0 && examIds.length > 0;
  const hasBanks = studentIds.length > 0 && bankIds.length > 0;

  const [allAttempts, allPracticeLogs] = await Promise.all([
    hasExams
      ? prisma.attempt.findMany({
          where: buildAttemptWhere(examIds, studentIds, minWindowStartAt, endAt),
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
    hasBanks
      ? prisma.selfPracticeLog.findMany({
          where: {
            bankId: { in: bankIds },
            studentId: { in: studentIds },
            createdAt: { gte: minWindowStartAt, lte: endAt },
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

  const startMs = startAt.getTime();
  const endMs = endAt.getTime();
  const prevStartMs = prevPeriod.startAt.getTime();
  const prevEndMs = prevPeriod.endAt.getTime();
  const trendStartMs = trendStartAt.getTime();

  const attempts: Array<(typeof allAttempts)[number]> = [];
  const prevAttempts: Array<(typeof allAttempts)[number]> = [];
  const trendAttempts: Array<(typeof allAttempts)[number]> = [];
  const neededExamIdSet = new Set<number>();

  for (const a of allAttempts) {
    const activityAt =
      a.status === "SUBMITTED"
        ? (a.submittedAt ?? a.lastSavedAt ?? a.startedAt)
        : (a.lastSavedAt ?? a.startedAt);
    const ms = activityAt.getTime();
    const inCur = ms >= startMs && ms <= endMs;
    const inPrev = ms >= prevStartMs && ms <= prevEndMs;
    const inTrend = ms >= trendStartMs && ms <= endMs;
    if (inCur) attempts.push(a);
    if (inPrev) prevAttempts.push(a);
    if (inTrend) trendAttempts.push(a);
    if ((inCur || inPrev) && a.status === "SUBMITTED" && a.score !== null) {
      neededExamIdSet.add(a.examId);
    }
  }

  const practiceLogs: Array<(typeof allPracticeLogs)[number]> = [];
  const prevPracticeLogs: Array<(typeof allPracticeLogs)[number]> = [];
  const trendPracticeLogs: Array<(typeof allPracticeLogs)[number]> = [];
  for (const log of allPracticeLogs) {
    const ms = log.createdAt.getTime();
    if (ms >= startMs && ms <= endMs) practiceLogs.push(log);
    if (ms >= prevStartMs && ms <= prevEndMs) prevPracticeLogs.push(log);
    if (ms >= trendStartMs && ms <= endMs) trendPracticeLogs.push(log);
  }

  const examMaxScoreMap = await loadExamMaxScoreMap(Array.from(neededExamIdSet));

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

  let classExamPctSum = 0;
  let classExamPctCount = 0;
  let classPracticeCorrect = 0;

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
      const maxScore = examMaxScoreMap.get(a.examId) ?? 0;
      if (maxScore > 0 && a.score !== null) {
        const pct = (a.score / maxScore) * 100;
        acc.examPctSum += pct;
        acc.examPctCount += 1;
        classExamPctSum += pct;
        classExamPctCount += 1;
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
    if (log.isCorrect) {
      acc.practiceCorrectCount += 1;
      classPracticeCorrect += 1;
    }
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
    const participationType = resolveParticipationType(acc.examAttemptCount, acc.practiceCount);
    return {
      studentId: e.student.id,
      studentNo: e.student.studentNo,
      name: e.student.name,
      active,
      participationType,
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
  const activeRate = totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 1000) / 10 : 0;
  const totalStudySec = students.reduce((sum, s) => sum + s.totalStudySec, 0);
  const totalExamAttempts = students.reduce((sum, s) => sum + s.examAttemptCount, 0);
  const totalExamSubmitted = students.reduce((sum, s) => sum + s.examSubmittedCount, 0);
  const totalPracticeAnswers = students.reduce((sum, s) => sum + s.practiceCount, 0);
  const totalActions = totalExamAttempts + totalPracticeAnswers;

  const avgExamScorePct =
    classExamPctCount > 0 ? Math.round((classExamPctSum / classExamPctCount) * 10) / 10 : null;
  const practiceAccuracyPct =
    totalPracticeAnswers > 0
      ? Math.round((classPracticeCorrect / totalPracticeAnswers) * 1000) / 10
      : null;
  const overallAccuracyPct = computeOverallAccuracy(avgExamScorePct, practiceAccuracyPct);

  // 上一同等周期统计（用于 KPI 环比）
  const prevActiveStudentIds = new Set<number>();
  let prevTotalStudySec = 0;
  let prevExamPctSum = 0;
  let prevExamPctCount = 0;
  let prevPracticeCorrect = 0;

  for (const a of prevAttempts) {
    prevActiveStudentIds.add(a.studentId);
    prevTotalStudySec += Math.max(0, a.elapsedSec);
    if (a.status === "SUBMITTED") {
      const maxScore = examMaxScoreMap.get(a.examId) ?? 0;
      if (maxScore > 0 && a.score !== null) {
        prevExamPctSum += (a.score / maxScore) * 100;
        prevExamPctCount += 1;
      }
    }
  }
  for (const log of prevPracticeLogs) {
    prevActiveStudentIds.add(log.studentId);
    prevTotalStudySec += Math.max(0, log.durationSec);
    if (log.isCorrect) prevPracticeCorrect += 1;
  }

  const prevActiveRate =
    totalStudents > 0 ? Math.round((prevActiveStudentIds.size / totalStudents) * 1000) / 10 : 0;
  const prevTotalActions = prevAttempts.length + prevPracticeLogs.length;
  const prevAvgExamScorePct =
    prevExamPctCount > 0 ? Math.round((prevExamPctSum / prevExamPctCount) * 10) / 10 : null;
  const prevPracticeAccuracyPct =
    prevPracticeLogs.length > 0
      ? Math.round((prevPracticeCorrect / prevPracticeLogs.length) * 1000) / 10
      : null;
  const prevOverallAccuracyPct = computeOverallAccuracy(prevAvgExamScorePct, prevPracticeAccuracyPct);

  const comparison: MonitorComparison = {
    previousLabel: prevPeriod.label,
    activeRateDeltaPct:
      totalStudents > 0 ? Math.round((activeRate - prevActiveRate) * 10) / 10 : null,
    totalActionsDeltaPct: roundDeltaPercent(totalActions, prevTotalActions),
    totalStudySecDeltaPct: roundDeltaPercent(totalStudySec, prevTotalStudySec),
    overallAccuracyDeltaPct:
      overallAccuracyPct !== null && prevOverallAccuracyPct !== null
        ? Math.round((overallAccuracyPct - prevOverallAccuracyPct) * 10) / 10
        : null,
  };

  // 参与分层统计
  const participationCounts: Record<MonitorParticipationType, number> = {
    both: 0,
    exam_only: 0,
    practice_only: 0,
    inactive: 0,
  };
  for (const s of students) {
    participationCounts[s.participationType] += 1;
  }
  const participationBuckets: MonitorParticipationBucket[] = [
    { key: "both", label: "双线学习", count: participationCounts.both },
    { key: "exam_only", label: "仅练习/考试", count: participationCounts.exam_only },
    { key: "practice_only", label: "仅自主刷题", count: participationCounts.practice_only },
    { key: "inactive", label: "未学习", count: participationCounts.inactive },
  ];

  // 近 N 天日趋势序列（用于 Sparkline）
  const trendMap = new Map<
    string,
    { examAttemptCount: number; practiceAnswerCount: number; activeStudents: Set<number> }
  >();
  for (let i = 0; i < trendSpanDays; i++) {
    const d = shiftShanghaiDate(trendStartDate, i);
    trendMap.set(d, {
      examAttemptCount: 0,
      practiceAnswerCount: 0,
      activeStudents: new Set<number>(),
    });
  }
  for (const a of trendAttempts) {
    const d = toShanghaiDateStr(a.submittedAt ?? a.lastSavedAt ?? a.startedAt);
    const bucket = trendMap.get(d);
    if (!bucket) continue;
    bucket.examAttemptCount += 1;
    bucket.activeStudents.add(a.studentId);
  }
  for (const log of trendPracticeLogs) {
    const d = toShanghaiDateStr(log.createdAt);
    const bucket = trendMap.get(d);
    if (!bucket) continue;
    bucket.practiceAnswerCount += 1;
    bucket.activeStudents.add(log.studentId);
  }
  const dailyTrend: MonitorDailyTrendPoint[] = Array.from(trendMap.entries()).map(([d, b]) => ({
    date: d,
    label: d.slice(5),
    activeStudentCount: b.activeStudents.size,
    totalActions: b.examAttemptCount + b.practiceAnswerCount,
    examAttemptCount: b.examAttemptCount,
    practiceAnswerCount: b.practiceAnswerCount,
  }));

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
      activeRate,
      totalExamAttempts,
      totalExamSubmitted,
      totalPracticeAnswers,
      totalStudySec,
      avgStudySecPerActive: activeStudents > 0 ? Math.round(totalStudySec / activeStudents) : 0,
      avgStudySecPerStudent: totalStudents > 0 ? Math.round(totalStudySec / totalStudents) : 0,
      avgExamScorePct,
      practiceAccuracyPct,
      overallAccuracyPct,
      comparison,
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
    participationBuckets,
    dailyTrend,
    hourlyDistribution,
    students,
  };
}

export async function getClassMonitorHeatmap(
  teacherId: number,
  classId: number,
  options: { subjectKey?: string | null; days?: number; departmentId?: number | null },
): Promise<ClassMonitorHeatmap | null> {
  const [scope, enrollments] = await Promise.all([
    loadTeacherClassScope(teacherId, classId, { departmentId: options.departmentId }),
    prisma.enrollment.findMany({
      where: { classId, student: { deletedAt: null } },
      select: { studentId: true },
    }),
  ]);
  if (!scope) return null;

  const clampedDays = Math.min(365, Math.max(30, Math.floor(options.days ?? 180)));
  const endDate = toShanghaiDateStr(new Date());
  const startDate = shiftShanghaiDate(endDate, -(clampedDays - 1));
  const startAt = new Date(`${startDate}T00:00:00.000+08:00`);
  const endAt = new Date(`${endDate}T23:59:59.999+08:00`);

  const { selectedSubjectKey, exams, banks } = filterScopeBySubject(
    scope.scopedExams,
    scope.scopedBanks,
    scope.subjects,
    options.subjectKey,
  );

  const studentIds = enrollments.map((e) => e.studentId);
  const examIds = exams.map((e) => e.id);
  const bankIds = banks.map((b) => b.id);

  const [attempts, practiceLogs] = await Promise.all([
    studentIds.length > 0 && examIds.length > 0
      ? prisma.attempt.findMany({
          where: buildAttemptWhere(examIds, studentIds, startAt, endAt),
          select: {
            studentId: true,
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
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const dayMap = new Map<
    string,
    { examAttemptCount: number; practiceAnswerCount: number; activeStudents: Set<number> }
  >();
  for (let i = 0; i < clampedDays; i++) {
    const d = shiftShanghaiDate(startDate, i);
    dayMap.set(d, {
      examAttemptCount: 0,
      practiceAnswerCount: 0,
      activeStudents: new Set<number>(),
    });
  }

  for (const a of attempts) {
    const d = toShanghaiDateStr(a.submittedAt ?? a.lastSavedAt ?? a.startedAt);
    const bucket = dayMap.get(d);
    if (!bucket) continue;
    bucket.examAttemptCount += 1;
    bucket.activeStudents.add(a.studentId);
  }
  for (const log of practiceLogs) {
    const d = toShanghaiDateStr(log.createdAt);
    const bucket = dayMap.get(d);
    if (!bucket) continue;
    bucket.practiceAnswerCount += 1;
    bucket.activeStudents.add(log.studentId);
  }

  const days: MonitorHeatmapDay[] = Array.from(dayMap.entries()).map(([d, b]) => ({
    date: d,
    activeStudentCount: b.activeStudents.size,
    totalActions: b.examAttemptCount + b.practiceAnswerCount,
    examAttemptCount: b.examAttemptCount,
    practiceAnswerCount: b.practiceAnswerCount,
  }));

  return {
    classId: scope.classInfo.id,
    selectedSubjectKey,
    startDate,
    endDate,
    days,
  };
}

export async function getStudentMonitorTimeline(
  teacherId: number,
  classId: number,
  studentId: number,
  options: {
    subjectKey?: string | null;
    range?: string | null;
    date?: string | null;
    startDate?: string | null;
    endDate?: string | null;
  },
): Promise<StudentMonitorTimeline | null> {
  const [scope, enrollment] = await Promise.all([
    loadTeacherClassScope(teacherId, classId),
    prisma.enrollment.findFirst({
      where: { classId, studentId, student: { deletedAt: null } },
      select: {
        student: { select: { id: true, studentNo: true, name: true } },
      },
    }),
  ]);
  if (!scope || !enrollment) return null;

  const isAllRange = options.range === "all";
  let rangeInfo: StudentTimelineRangeInfo;
  let startAt: Date | null = null;
  let endAt: Date | null = null;

  if (isAllRange) {
    const todayStr = toShanghaiDateStr(new Date());
    rangeInfo = {
      range: "all",
      date: todayStr,
      startDate: "",
      endDate: todayStr,
      days: 0,
      label: "全部时间",
    };
  } else {
    const resolved = resolveMonitorRange({
      range: options.range,
      date: options.date,
      startDate: options.startDate,
      endDate: options.endDate,
    });
    startAt = resolved.startAt;
    endAt = resolved.endAt;
    rangeInfo = {
      range: resolved.range,
      date: resolved.date,
      startDate: resolved.startDate,
      endDate: resolved.endDate,
      days: resolved.days,
      label: resolved.label,
    };
  }

  const { selectedSubjectKey, exams, banks } = filterScopeBySubject(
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
          where:
            startAt && endAt
              ? buildAttemptWhere(examIds, [studentId], startAt, endAt)
              : { examId: { in: examIds }, studentId },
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
            ...(startAt && endAt ? { createdAt: { gte: startAt, lte: endAt } } : {}),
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

  const examMaxScoreMap = await loadExamMaxScoreMap(
    Array.from(new Set(attempts.map((a) => a.examId))),
  );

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
      maxScore: examMaxScoreMap.get(a.examId) ?? 0,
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
    subjects: scope.subjects,
    selectedSubjectKey,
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
