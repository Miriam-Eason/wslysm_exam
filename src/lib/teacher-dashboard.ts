// 教师端「仪表盘」服务端聚合服务（统一 Asia/Shanghai UTC+8 口径）
import { prisma } from "@/lib/prisma";
import {
  UNCATEGORIZED_SUBJECT_COLOR,
  UNCATEGORIZED_SUBJECT_NAME,
} from "@/lib/student-practice";
import { toShanghaiDateStr } from "@/lib/teacher-monitor";

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_SOON_MS = 48 * 60 * 60 * 1000;
const ONGOING_LIMIT = 6;

export type DashboardRangePreset = "today" | "7d" | "30d";

export type DashboardRangeInfo = {
  range: DashboardRangePreset;
  startDate: string;
  endDate: string;
  label: string;
  previousLabel: string;
};

export type DashboardSummary = {
  totalClasses: number;
  totalStudents: number;
  activeStudents: number;
  activeRate: number;
  totalExamAttempts: number;
  totalPracticeAnswers: number;
  totalActions: number;
  avgExamScorePct: number | null;
  practiceAccuracyPct: number | null;
  overallAccuracyPct: number | null;
  ongoingExamCount: number;
  dueSoonCount: number;
  totalPendingSubmissions: number;
  comparison: {
    activeRateDeltaPct: number | null;
    totalActionsDeltaPct: number | null;
    overallAccuracyDeltaPct: number | null;
  };
};

export type DashboardOngoingExam = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectName: string;
  subjectColor: string;
  classNames: string[];
  deadline: string | null;
  isDueSoon: boolean;
  expectedStudentCount: number;
  submittedStudentCount: number;
  completionRate: number;
  avgScorePct: number | null;
  createdAt: string;
};

export type DashboardClassGlance = {
  classId: number;
  className: string;
  studentCount: number;
  activeStudentCount: number;
  activeRate: number;
  overallAccuracyPct: number | null;
  totalActions: number;
  dailyActiveCounts: number[];
  latestActiveCount: number;
};

export type TeacherDashboardData = {
  generatedAtMs: number;
  rangeInfo: DashboardRangeInfo;
  trendLabels: string[];
  summary: DashboardSummary;
  ongoingExams: DashboardOngoingExam[];
  hasMoreOngoingExams: boolean;
  classes: DashboardClassGlance[];
};

function shiftShanghaiDate(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T00:00:00.000Z`);
  return new Date(base.getTime() + deltaDays * DAY_MS).toISOString().slice(0, 10);
}

export function normalizeDashboardRange(raw?: string | null): DashboardRangePreset | null {
  if (!raw || raw.trim() === "") return "7d";
  const value = raw.trim();
  if (value === "today" || value === "7d" || value === "30d") {
    return value;
  }
  return null;
}

function resolveDashboardRange(
  range: DashboardRangePreset,
  now: Date,
): {
  rangeInfo: DashboardRangeInfo;
  startAt: Date;
  endAt: Date;
  prevStartAt: Date;
  prevEndAt: Date;
  trendDates: string[];
  trendStartAt: Date;
} {
  const todayStr = toShanghaiDateStr(now);
  let startDate = shiftShanghaiDate(todayStr, -6);
  let label = "近 7 天";
  let previousLabel = "较前 7 天";
  let spanDays = 7;
  let trendSpanDays = 7;

  if (range === "today") {
    startDate = todayStr;
    label = "今日";
    previousLabel = "较昨日";
    spanDays = 1;
    trendSpanDays = 7;
  } else if (range === "30d") {
    startDate = shiftShanghaiDate(todayStr, -29);
    label = "近 30 天";
    previousLabel = "较前 30 天";
    spanDays = 30;
    trendSpanDays = 14;
  }

  const endDate = todayStr;
  const startAt = new Date(`${startDate}T00:00:00.000+08:00`);
  const endAt = new Date(`${endDate}T23:59:59.999+08:00`);

  const prevEndDate = shiftShanghaiDate(startDate, -1);
  const prevStartDate = shiftShanghaiDate(startDate, -spanDays);
  const prevStartAt = new Date(`${prevStartDate}T00:00:00.000+08:00`);
  const prevEndAt = new Date(`${prevEndDate}T23:59:59.999+08:00`);

  const trendStartDate = shiftShanghaiDate(endDate, -(trendSpanDays - 1));
  const trendStartAt = new Date(`${trendStartDate}T00:00:00.000+08:00`);
  const trendDates = Array.from({ length: trendSpanDays }, (_, i) =>
    shiftShanghaiDate(trendStartDate, i),
  );

  return {
    rangeInfo: {
      range,
      startDate,
      endDate,
      label,
      previousLabel,
    },
    startAt,
    endAt,
    prevStartAt,
    prevEndAt,
    trendDates,
    trendStartAt,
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

export async function getTeacherDashboard(
  teacherId: number,
  range: DashboardRangePreset = "7d",
  options?: { departmentId?: number | null },
): Promise<TeacherDashboardData> {
  const now = new Date();
  const nowMs = now.getTime();
  const { rangeInfo, startAt, endAt, prevStartAt, prevEndAt, trendDates, trendStartAt } =
    resolveDashboardRange(range, now);

  const deptId =
    options?.departmentId !== undefined
      ? options.departmentId
      : (
          await prisma.teacher.findUnique({
            where: { id: teacherId },
            select: { departmentId: true },
          })
        )?.departmentId ?? null;

  const [teachingClasses, exams, ownBanks, savedBankRows] = await Promise.all([
    prisma.class.findMany({
      where: { teachers: { some: { teacherId } } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        enrollments: {
          where: { student: { deletedAt: null } },
          select: { studentId: true },
        },
      },
    }),
    prisma.exam.findMany({
      where: { createdBy: teacherId, deletedAt: null },
      select: {
        id: true,
        name: true,
        type: true,
        deadline: true,
        closedAt: true,
        createdAt: true,
        subjectRef: { select: { name: true, color: true } },
        classes: { select: { classId: true, class: { select: { name: true } } } },
      },
    }),
    prisma.questionBank.findMany({
      where: { createdBy: teacherId },
      select: { id: true },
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
      select: { bankId: true },
    }),
  ]);

  const classStudentSets = new Map<number, Set<number>>();
  const allStudentSet = new Set<number>();
  for (const cls of teachingClasses) {
    const s = new Set<number>();
    for (const e of cls.enrollments) {
      s.add(e.studentId);
      allStudentSet.add(e.studentId);
    }
    classStudentSets.set(cls.id, s);
  }
  const allStudentIds = Array.from(allStudentSet);
  const teachingClassIdSet = new Set(teachingClasses.map((c) => c.id));

  const classExamSets = new Map<number, Set<number>>();
  for (const cls of teachingClasses) {
    classExamSets.set(cls.id, new Set<number>());
  }
  const scopedExamIdSet = new Set<number>();
  for (const exam of exams) {
    for (const ec of exam.classes) {
      if (teachingClassIdSet.has(ec.classId)) {
        scopedExamIdSet.add(exam.id);
        classExamSets.get(ec.classId)?.add(exam.id);
      }
    }
  }
  const scopedExamIds = Array.from(scopedExamIdSet);

  const visibleBankSet = new Set<number>();
  for (const b of ownBanks) visibleBankSet.add(b.id);
  for (const b of savedBankRows) visibleBankSet.add(b.bankId);
  const visibleBankIds = Array.from(visibleBankSet);

  // 进行中任务：未删除、未手动结束且尚未截止
  const ongoingRaw = exams
    .filter(
      (e) => e.closedAt === null && (e.deadline === null || e.deadline.getTime() > nowMs),
    )
    .sort((a, b) => {
      if (a.deadline && b.deadline) {
        return a.deadline.getTime() - b.deadline.getTime();
      }
      if (a.deadline && !b.deadline) return -1;
      if (!a.deadline && b.deadline) return 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  const ongoingExamIds = ongoingRaw.map((e) => e.id);
  const ongoingClassIds = Array.from(
    new Set(ongoingRaw.flatMap((e) => e.classes.map((c) => c.classId))),
  );

  const extraOngoingClassIds = ongoingClassIds.filter((id) => !teachingClassIdSet.has(id));
  const windowStartAt = trendStartAt < startAt ? trendStartAt : startAt;
  const overallStartAt = prevStartAt < windowStartAt ? prevStartAt : windowStartAt;
  const hasExamScope = allStudentIds.length > 0 && scopedExamIds.length > 0;
  const hasBankScope = allStudentIds.length > 0 && visibleBankIds.length > 0;

  const [
    allPeriodAttempts,
    allPeriodPracticeLogs,
    extraOngoingEnrollments,
    ongoingSubmittedAttempts,
  ] = await Promise.all([
    hasExamScope
      ? prisma.attempt.findMany({
          where: buildAttemptWhere(scopedExamIds, allStudentIds, overallStartAt, endAt),
          select: {
            examId: true,
            studentId: true,
            status: true,
            score: true,
            startedAt: true,
            lastSavedAt: true,
            submittedAt: true,
          },
        })
      : Promise.resolve([]),
    hasBankScope
      ? prisma.selfPracticeLog.findMany({
          where: {
            bankId: { in: visibleBankIds },
            studentId: { in: allStudentIds },
            createdAt: { gte: overallStartAt, lte: endAt },
          },
          select: {
            studentId: true,
            isCorrect: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    extraOngoingClassIds.length > 0
      ? prisma.enrollment.findMany({
          where: {
            classId: { in: extraOngoingClassIds },
            student: { deletedAt: null },
          },
          select: { classId: true, studentId: true },
        })
      : Promise.resolve([]),
    ongoingExamIds.length > 0
      ? prisma.attempt.findMany({
          where: {
            examId: { in: ongoingExamIds },
            status: "SUBMITTED",
          },
          select: { examId: true, studentId: true, score: true },
        })
      : Promise.resolve([]),
  ]);

  const submittedExamIdSet = new Set<number>();
  for (const a of allPeriodAttempts) {
    if (a.status === "SUBMITTED" && a.score !== null) {
      submittedExamIdSet.add(a.examId);
    }
  }
  for (const a of ongoingSubmittedAttempts) {
    if (a.score !== null) {
      submittedExamIdSet.add(a.examId);
    }
  }
  const submittedExamIds = Array.from(submittedExamIdSet);
  const examScoreRows =
    submittedExamIds.length > 0
      ? await prisma.examQuestion.groupBy({
          by: ["examId"],
          where: { examId: { in: submittedExamIds } },
          _sum: { score: true },
        })
      : [];
  const examMaxScoreMap = new Map<number, number>(
    examScoreRows.map((row) => [row.examId, row._sum.score ?? 0]),
  );

  const startMs = startAt.getTime();
  const endMs = endAt.getTime();
  const prevStartMs = prevStartAt.getTime();
  const prevEndMs = prevEndAt.getTime();
  const trendStartMs = trendStartAt.getTime();

  // 全局与各班聚合容器
  const activeStudentGlobal = new Set<number>();
  let globalExamAttemptCount = 0;
  let globalExamPctSum = 0;
  let globalExamPctCount = 0;
  let globalPracticeCount = 0;
  let globalPracticeCorrect = 0;

  // 上一同等周期聚合（环比）
  const prevActiveStudents = new Set<number>();
  let prevAttemptCount = 0;
  let prevExamPctSum = 0;
  let prevExamPctCount = 0;
  let prevPracticeCount = 0;
  let prevPracticeCorrect = 0;

  type ClassAcc = {
    activeStudents: Set<number>;
    examAttemptCount: number;
    examPctSum: number;
    examPctCount: number;
    practiceCount: number;
    practiceCorrect: number;
    dailyActive: Map<string, Set<number>>;
  };
  const classAccMap = new Map<number, ClassAcc>();
  for (const cls of teachingClasses) {
    const dailyActive = new Map<string, Set<number>>();
    for (const d of trendDates) {
      dailyActive.set(d, new Set<number>());
    }
    classAccMap.set(cls.id, {
      activeStudents: new Set<number>(),
      examAttemptCount: 0,
      examPctSum: 0,
      examPctCount: 0,
      practiceCount: 0,
      practiceCorrect: 0,
      dailyActive,
    });
  }

  for (const a of allPeriodAttempts) {
    const activityAt =
      a.status === "SUBMITTED"
        ? (a.submittedAt ?? a.lastSavedAt ?? a.startedAt)
        : (a.lastSavedAt ?? a.startedAt);
    const ms = activityAt.getTime();
    const inCurrent = ms >= startMs && ms <= endMs;
    const inTrend = ms >= trendStartMs && ms <= endMs;
    const inPrev = ms >= prevStartMs && ms <= prevEndMs;
    const dayStr = inTrend ? toShanghaiDateStr(activityAt) : "";
    const maxScore = examMaxScoreMap.get(a.examId) ?? 0;
    const scorePct =
      a.status === "SUBMITTED" && maxScore > 0 && a.score !== null
        ? (a.score / maxScore) * 100
        : null;

    if (inCurrent) {
      activeStudentGlobal.add(a.studentId);
      globalExamAttemptCount += 1;
      if (scorePct !== null) {
        globalExamPctSum += scorePct;
        globalExamPctCount += 1;
      }
    }

    if (inPrev) {
      prevActiveStudents.add(a.studentId);
      prevAttemptCount += 1;
      if (scorePct !== null) {
        prevExamPctSum += scorePct;
        prevExamPctCount += 1;
      }
    }

    if (inCurrent || inTrend) {
      for (const cls of teachingClasses) {
        const sSet = classStudentSets.get(cls.id);
        const eSet = classExamSets.get(cls.id);
        if (!sSet?.has(a.studentId) || !eSet?.has(a.examId)) continue;
        const acc = classAccMap.get(cls.id)!;
        if (inCurrent) {
          acc.activeStudents.add(a.studentId);
          acc.examAttemptCount += 1;
          if (scorePct !== null) {
            acc.examPctSum += scorePct;
            acc.examPctCount += 1;
          }
        }
        if (inTrend) {
          acc.dailyActive.get(dayStr)?.add(a.studentId);
        }
      }
    }
  }

  for (const log of allPeriodPracticeLogs) {
    const ms = log.createdAt.getTime();
    const inCurrent = ms >= startMs && ms <= endMs;
    const inTrend = ms >= trendStartMs && ms <= endMs;
    const inPrev = ms >= prevStartMs && ms <= prevEndMs;
    const dayStr = inTrend ? toShanghaiDateStr(log.createdAt) : "";

    if (inCurrent) {
      activeStudentGlobal.add(log.studentId);
      globalPracticeCount += 1;
      if (log.isCorrect) globalPracticeCorrect += 1;
    }

    if (inPrev) {
      prevActiveStudents.add(log.studentId);
      prevPracticeCount += 1;
      if (log.isCorrect) prevPracticeCorrect += 1;
    }

    if (inCurrent || inTrend) {
      for (const cls of teachingClasses) {
        const sSet = classStudentSets.get(cls.id);
        if (!sSet?.has(log.studentId)) continue;
        const acc = classAccMap.get(cls.id)!;
        if (inCurrent) {
          acc.activeStudents.add(log.studentId);
          acc.practiceCount += 1;
          if (log.isCorrect) acc.practiceCorrect += 1;
        }
        if (inTrend) {
          acc.dailyActive.get(dayStr)?.add(log.studentId);
        }
      }
    }
  }

  const totalStudents = allStudentIds.length;
  const activeStudents = activeStudentGlobal.size;
  const activeRate =
    totalStudents > 0 ? Math.round((activeStudents / totalStudents) * 1000) / 10 : 0;
  const totalActions = globalExamAttemptCount + globalPracticeCount;
  const avgExamScorePct =
    globalExamPctCount > 0
      ? Math.round((globalExamPctSum / globalExamPctCount) * 10) / 10
      : null;
  const practiceAccuracyPct =
    globalPracticeCount > 0
      ? Math.round((globalPracticeCorrect / globalPracticeCount) * 1000) / 10
      : null;
  const overallAccuracyPct = computeOverallAccuracy(avgExamScorePct, practiceAccuracyPct);

  const prevActiveRate =
    totalStudents > 0 ? Math.round((prevActiveStudents.size / totalStudents) * 1000) / 10 : 0;
  const prevTotalActions = prevAttemptCount + prevPracticeCount;
  const prevAvgExamScorePct =
    prevExamPctCount > 0 ? Math.round((prevExamPctSum / prevExamPctCount) * 10) / 10 : null;
  const prevPracticeAccuracyPct =
    prevPracticeCount > 0
      ? Math.round((prevPracticeCorrect / prevPracticeCount) * 1000) / 10
      : null;
  const prevOverallAccuracyPct = computeOverallAccuracy(
    prevAvgExamScorePct,
    prevPracticeAccuracyPct,
  );

  // 进行中任务交卷进度聚合（授课班级直接复用 classStudentSets，避免重复查 Enrollment）
  const ongoingClassStudentMap = new Map<number, Set<number>>();
  for (const cid of ongoingClassIds) {
    const existing = classStudentSets.get(cid);
    if (existing) {
      ongoingClassStudentMap.set(cid, existing);
    }
  }
  for (const row of extraOngoingEnrollments) {
    let set = ongoingClassStudentMap.get(row.classId);
    if (!set) {
      set = new Set<number>();
      ongoingClassStudentMap.set(row.classId, set);
    }
    set.add(row.studentId);
  }

  const submittedByExam = new Map<
    number,
    Array<{ studentId: number; score: number | null }>
  >();
  for (const a of ongoingSubmittedAttempts) {
    let list = submittedByExam.get(a.examId);
    if (!list) {
      list = [];
      submittedByExam.set(a.examId, list);
    }
    list.push({ studentId: a.studentId, score: a.score });
  }

  const ongoingExamsAll: DashboardOngoingExam[] = ongoingRaw.map((exam) => {
    const expectedSet = new Set<number>();
    for (const ec of exam.classes) {
      const members = ongoingClassStudentMap.get(ec.classId);
      if (!members) continue;
      for (const sid of members) expectedSet.add(sid);
    }
    const expectedStudentCount = expectedSet.size;
    const submittedRows = submittedByExam.get(exam.id) ?? [];
    const submittedStudentSet = new Set<number>();
    let scorePctSum = 0;
    let scorePctCount = 0;
    const maxScore = examMaxScoreMap.get(exam.id) ?? 0;

    for (const r of submittedRows) {
      if (expectedSet.has(r.studentId)) {
        submittedStudentSet.add(r.studentId);
      }
      if (maxScore > 0 && r.score !== null) {
        scorePctSum += (r.score / maxScore) * 100;
        scorePctCount += 1;
      }
    }

    const submittedStudentCount = submittedStudentSet.size;
    const completionRate =
      expectedStudentCount > 0
        ? Math.min(100, Math.round((submittedStudentCount / expectedStudentCount) * 100))
        : 0;
    const isDueSoon =
      exam.deadline !== null && exam.deadline.getTime() - nowMs <= DUE_SOON_MS;

    return {
      id: exam.id,
      name: exam.name,
      type: exam.type,
      subjectName: exam.subjectRef?.name ?? UNCATEGORIZED_SUBJECT_NAME,
      subjectColor: exam.subjectRef?.color ?? UNCATEGORIZED_SUBJECT_COLOR,
      classNames: exam.classes.map((c) => c.class.name),
      deadline: exam.deadline ? exam.deadline.toISOString() : null,
      isDueSoon,
      expectedStudentCount,
      submittedStudentCount,
      completionRate,
      avgScorePct:
        scorePctCount > 0 ? Math.round((scorePctSum / scorePctCount) * 10) / 10 : null,
      createdAt: exam.createdAt.toISOString(),
    };
  });

  const dueSoonCount = ongoingExamsAll.filter((e) => e.isDueSoon).length;
  const totalPendingSubmissions = ongoingExamsAll.reduce(
    (sum, e) => sum + Math.max(0, e.expectedStudentCount - e.submittedStudentCount),
    0,
  );

  // 各班学情速览（按活跃率从低到高预警排序）
  const classes: DashboardClassGlance[] = teachingClasses
    .map((cls) => {
      const studentCount = classStudentSets.get(cls.id)?.size ?? 0;
      const acc = classAccMap.get(cls.id)!;
      const activeStudentCount = acc.activeStudents.size;
      const classActiveRate =
        studentCount > 0 ? Math.round((activeStudentCount / studentCount) * 1000) / 10 : 0;
      const classAvgExamPct =
        acc.examPctCount > 0 ? Math.round((acc.examPctSum / acc.examPctCount) * 10) / 10 : null;
      const classPracticePct =
        acc.practiceCount > 0
          ? Math.round((acc.practiceCorrect / acc.practiceCount) * 1000) / 10
          : null;
      const classOverallAccuracy = computeOverallAccuracy(classAvgExamPct, classPracticePct);
      const dailyActiveCounts = trendDates.map((d) => acc.dailyActive.get(d)?.size ?? 0);

      return {
        classId: cls.id,
        className: cls.name,
        studentCount,
        activeStudentCount,
        activeRate: classActiveRate,
        overallAccuracyPct: classOverallAccuracy,
        totalActions: acc.examAttemptCount + acc.practiceCount,
        dailyActiveCounts,
        latestActiveCount: dailyActiveCounts[dailyActiveCounts.length - 1] ?? 0,
      };
    })
    .sort((a, b) => {
      if (a.studentCount === 0 && b.studentCount > 0) return 1;
      if (b.studentCount === 0 && a.studentCount > 0) return -1;
      if (a.activeRate !== b.activeRate) return a.activeRate - b.activeRate;
      if (a.studentCount !== b.studentCount) return b.studentCount - a.studentCount;
      return a.className.localeCompare(b.className, "zh-CN");
    });

  return {
    generatedAtMs: nowMs,
    rangeInfo,
    trendLabels: trendDates.map((d) => d.slice(5)),
    summary: {
      totalClasses: teachingClasses.length,
      totalStudents,
      activeStudents,
      activeRate,
      totalExamAttempts: globalExamAttemptCount,
      totalPracticeAnswers: globalPracticeCount,
      totalActions,
      avgExamScorePct,
      practiceAccuracyPct,
      overallAccuracyPct,
      ongoingExamCount: ongoingExamsAll.length,
      dueSoonCount,
      totalPendingSubmissions,
      comparison: {
        activeRateDeltaPct:
          totalStudents > 0 ? Math.round((activeRate - prevActiveRate) * 10) / 10 : null,
        totalActionsDeltaPct: roundDeltaPercent(totalActions, prevTotalActions),
        overallAccuracyDeltaPct:
          overallAccuracyPct !== null && prevOverallAccuracyPct !== null
            ? Math.round((overallAccuracyPct - prevOverallAccuracyPct) * 10) / 10
            : null,
      },
    },
    ongoingExams: ongoingExamsAll.slice(0, ONGOING_LIMIT),
    hasMoreOngoingExams: ongoingExamsAll.length > ONGOING_LIMIT,
    classes,
  };
}
