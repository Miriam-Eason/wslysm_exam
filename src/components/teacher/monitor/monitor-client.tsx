"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type {
  ClassMonitorOverview,
  MonitorHourlyBucket,
  MonitorRangePreset,
  MonitorStudentRow,
  StudentMonitorTimeline,
} from "@/lib/teacher-monitor";
import type { StudentAttemptDetail } from "@/lib/stats";

type ClassOption = {
  id: number;
  name: string;
  studentCount: number;
};

type StudentStatusFilter = "all" | "active" | "inactive";
type StudentSortKey = "studyDesc" | "actionsDesc" | "inactiveFirst" | "studentNoAsc";

const RANGE_PRESETS: Array<{ key: Exclude<MonitorRangePreset, "date">; label: string }> = [
  { key: "today", label: "今天" },
  { key: "yesterday", label: "昨天" },
  { key: "7d", label: "近 7 天" },
  { key: "30d", label: "近 30 天" },
];

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "单选",
  MULTIPLE_CHOICE: "多选",
  TRUE_FALSE: "判断",
  FILL_BLANK: "填空",
};

function formatDuration(sec: number): string {
  if (sec <= 0) return "0 分钟";
  if (sec < 60) return `${sec} 秒`;
  const totalMin = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (totalMin < 60) {
    return remSec > 0 && totalMin < 10 ? `${totalMin}分${remSec}秒` : `${totalMin} 分钟`;
  }
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}小时${mins}分` : `${hours} 小时`;
}

function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function MonitorClient({
  classes,
  initialClassId,
  todayDate,
}: {
  classes: ClassOption[];
  initialClassId: number;
  todayDate: string;
}) {
  const [classId, setClassId] = useState<number>(initialClassId);
  const [subjectKey, setSubjectKey] = useState<string>("all");
  const [range, setRange] = useState<MonitorRangePreset>("today");
  const [date, setDate] = useState<string>(todayDate);

  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<ClassMonitorOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StudentStatusFilter>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<StudentSortKey>("studyDesc");
  const [hoveredHour, setHoveredHour] = useState<MonitorHourlyBucket | null>(null);

  // 学生个人时间线抽屉
  const [selectedStudent, setSelectedStudent] = useState<MonitorStudentRow | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineData, setTimelineData] = useState<StudentMonitorTimeline | null>(null);
  const [timelineError, setTimelineError] = useState<string | null>(null);

  // 答卷详情弹窗
  const [attemptTarget, setAttemptTarget] = useState<{
    examId: number;
    examName: string;
    attemptId: number;
    studentId: number;
    studentName: string;
    studentNo: string;
  } | null>(null);
  const [attemptLoading, setAttemptLoading] = useState(false);
  const [attemptDetail, setAttemptDetail] = useState<StudentAttemptDetail | null>(null);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [onlyWrongInAttempt, setOnlyWrongInAttempt] = useState(false);

  // 班级总览加载
  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams({
          classId: String(classId),
          subject: subjectKey,
          range,
          ...(range === "date" ? { date } : {}),
        });
        const res = await fetch(`/api/teacher/monitor?${sp.toString()}`);
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载学情数据失败");
        }
        if (!cancelled) {
          const data = json.data as ClassMonitorOverview;
          setOverview(data);
          if (data.selectedSubjectKey !== subjectKey) {
            setSubjectKey(data.selectedSubjectKey);
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : "加载学情数据失败";
          setError(msg);
          toast.error(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [classId, subjectKey, range, date]);

  // 学生个人时间线加载
  useEffect(() => {
    if (!selectedStudent) return;
    let cancelled = false;
    async function run() {
      setTimelineLoading(true);
      setTimelineError(null);
      setTimelineData(null);
      try {
        const sp = new URLSearchParams({
          classId: String(classId),
          subject: subjectKey,
          range,
          ...(range === "date" ? { date } : {}),
        });
        const res = await fetch(
          `/api/teacher/monitor/students/${selectedStudent!.studentId}?${sp.toString()}`,
        );
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载学生记录失败");
        }
        if (!cancelled) setTimelineData(json.data as StudentMonitorTimeline);
      } catch (err) {
        if (!cancelled) {
          setTimelineError(err instanceof Error ? err.message : "加载学生记录失败");
        }
      } finally {
        if (!cancelled) setTimelineLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [selectedStudent, classId, subjectKey, range, date]);

  // 答卷详情加载
  useEffect(() => {
    if (!attemptTarget) return;
    let cancelled = false;
    async function run() {
      setAttemptLoading(true);
      setAttemptError(null);
      setAttemptDetail(null);
      try {
        const res = await fetch(
          `/api/exams/${attemptTarget!.examId}/students/${attemptTarget!.studentId}?attemptId=${attemptTarget!.attemptId}`,
        );
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载答卷失败");
        }
        if (!cancelled) setAttemptDetail(json.data as StudentAttemptDetail);
      } catch (err) {
        if (!cancelled) {
          setAttemptError(err instanceof Error ? err.message : "加载答卷失败");
        }
      } finally {
        if (!cancelled) setAttemptLoading(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [attemptTarget]);

  const filteredStudents = useMemo(() => {
    if (!overview) return [];
    const q = query.trim().toLowerCase();
    const list = overview.students.filter((s) => {
      if (statusFilter === "active" && !s.active) return false;
      if (statusFilter === "inactive" && s.active) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.studentNo.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "studyDesc") {
        return b.totalStudySec - a.totalStudySec || a.studentNo.localeCompare(b.studentNo);
      }
      if (sortBy === "actionsDesc") {
        const aAct = a.examAttemptCount + a.practiceCount;
        const bAct = b.examAttemptCount + b.practiceCount;
        return bAct - aAct || b.totalStudySec - a.totalStudySec;
      }
      if (sortBy === "inactiveFirst") {
        return Number(a.active) - Number(b.active) || a.studentNo.localeCompare(b.studentNo);
      }
      return a.studentNo.localeCompare(b.studentNo);
    });
  }, [overview, statusFilter, query, sortBy]);

  const maxHourlyTotal = useMemo(() => {
    if (!overview) return 1;
    return Math.max(
      1,
      ...overview.hourlyDistribution.map((b) => b.examAttemptCount + b.practiceAnswerCount),
    );
  }, [overview]);

  const activeSubjects = overview?.subjects ?? [];
  const summary = overview?.summary;

  return (
    <div className="flex flex-col gap-6">
      {/* 筛选条 */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-on-surface-variant">班级</span>
            <Select
              aria-label="选择班级"
              value={String(classId)}
              onChange={(e) => {
                setClassId(Number(e.target.value));
                setSubjectKey("all");
                setSelectedStudent(null);
              }}
              className="w-44"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}（{c.studentCount}人）
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-on-surface-variant">课程</span>
            <Select
              aria-label="选择课程"
              value={subjectKey}
              onChange={(e) => setSubjectKey(e.target.value)}
              className="w-44"
            >
              <option value="all">全部课程</option>
              {activeSubjects.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-surface-container p-1">
            {RANGE_PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setRange(p.key)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  range === p.key
                    ? "bg-surface-container-lowest text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <Input
            type="date"
            aria-label="指定日期"
            value={date}
            max={todayDate}
            onChange={(e) => {
              if (!e.target.value) return;
              setDate(e.target.value);
              setRange("date");
            }}
            className="w-40"
          />

          {overview && (
            <span className="ml-auto text-xs text-on-surface-variant">
              统计周期：{overview.rangeInfo.label}
            </span>
          )}
        </div>
      </Card>

      {loading && !overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : error && !overview ? (
        <Card className="p-8 text-center text-sm text-danger">{error}</Card>
      ) : overview && summary ? (
        <>
          {/* 4 张 KPI 指标卡 */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-on-surface-variant">参与学习人数</span>
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <Users className="size-4.5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-on-surface">
                {summary.activeStudents}
                <span className="text-base font-normal text-on-surface-variant">
                  {" "}
                  / {summary.totalStudents} 人
                </span>
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                参与率 {summary.activeRate}% · 未学习 {summary.inactiveStudents} 人
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-on-surface-variant">答题量</span>
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <BookOpenCheck className="size-4.5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-on-surface">
                {summary.totalExamAttempts + summary.totalPracticeAnswers}
                <span className="text-base font-normal text-on-surface-variant"> 次/题</span>
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                练习考试 {summary.totalExamAttempts} 次（交卷 {summary.totalExamSubmitted}）· 自主刷题{" "}
                {summary.totalPracticeAnswers} 题
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-on-surface-variant">班级学习时长</span>
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <Clock className="size-4.5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-on-surface">
                {formatDuration(summary.totalStudySec)}
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                活跃生均 {formatDuration(summary.avgStudySecPerActive)} · 全班生均{" "}
                {formatDuration(summary.avgStudySecPerStudent)}
              </p>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-on-surface-variant">答题高峰时段</span>
                <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                  <Activity className="size-4.5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight tabular-nums text-on-surface">
                {summary.peakHour ? summary.peakHour.label : "暂无记录"}
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                {summary.peakHour
                  ? `${summary.peakHour.activeStudentCount} 人活跃 · ${summary.peakHour.totalActions} 次答题`
                  : "当前周期暂无答题活动"}
              </p>
            </Card>
          </section>

          {/* 0-23 时答题时间段柱状图 */}
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-on-surface">答题时间段分布（0–23 时）</h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {hoveredHour
                    ? `${String(hoveredHour.hour).padStart(2, "0")}:00–${String(
                        (hoveredHour.hour + 1) % 24,
                      ).padStart(2, "0")}:00 · 活跃 ${hoveredHour.activeStudentCount} 人 · 练习考试 ${hoveredHour.examAttemptCount} 次 · 自主刷题 ${hoveredHour.practiceAnswerCount} 题`
                    : "悬浮或点击柱条查看对应小时的活跃人数与答题分布"}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-on-surface-variant">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-sm bg-primary" />
                  练习 / 考试
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block size-2.5 rounded-sm bg-success" />
                  自主刷题
                </span>
              </div>
            </div>

            <div className="mt-6 flex h-44 items-end gap-1.5 sm:gap-2">
              {overview.hourlyDistribution.map((b) => {
                const total = b.examAttemptCount + b.practiceAnswerCount;
                const totalPct = total > 0 ? Math.max((total / maxHourlyTotal) * 100, 8) : 0;
                const examPct = total > 0 ? (b.examAttemptCount / total) * 100 : 0;
                const practicePct = total > 0 ? (b.practiceAnswerCount / total) * 100 : 0;
                const isHovered = hoveredHour?.hour === b.hour;

                return (
                  <button
                    key={b.hour}
                    type="button"
                    onMouseEnter={() => setHoveredHour(b)}
                    onFocus={() => setHoveredHour(b)}
                    onClick={() => setHoveredHour(b)}
                    aria-label={`${b.hour}时，共${total}次答题，${b.activeStudentCount}人活跃`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 outline-none"
                  >
                    <span
                      className={cn(
                        "text-[10px] tabular-nums transition-opacity",
                        total > 0
                          ? isHovered
                            ? "font-semibold text-primary opacity-100"
                            : "text-on-surface-variant opacity-80"
                          : "opacity-0",
                      )}
                    >
                      {total}
                    </span>
                    <div
                      className={cn(
                        "flex h-32 w-full items-end overflow-hidden rounded-t-md bg-surface-container transition",
                        isHovered && "ring-2 ring-primary/40",
                      )}
                    >
                      {total > 0 && (
                        <div
                          className="flex w-full flex-col justify-end overflow-hidden rounded-t-md transition-[height] duration-300"
                          style={{ height: `${totalPct}%` }}
                        >
                          {practicePct > 0 && (
                            <div
                              className="w-full bg-success"
                              style={{ height: `${practicePct}%` }}
                            />
                          )}
                          {examPct > 0 && (
                            <div
                              className="w-full bg-primary"
                              style={{ height: `${examPct}%` }}
                            />
                          )}
                        </div>
                      )}
                    </div>
                    <span
                      className={cn(
                        "text-[10px] tabular-nums",
                        isHovered ? "font-semibold text-primary" : "text-on-surface-variant",
                      )}
                    >
                      {String(b.hour).padStart(2, "0")}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* 全班学生明细表 */}
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
              <div>
                <h2 className="text-base font-semibold text-on-surface">
                  学生学习明细（{filteredStudents.length} / {overview.students.length}）
                </h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  点击任意学生行查看该生在当前周期内的全部练习与自主刷题时间线
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl bg-surface-container p-1 text-xs">
                  {(
                    [
                      ["all", "全部"],
                      ["active", "已学习"],
                      ["inactive", "未学习"],
                    ] as const
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setStatusFilter(k)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 font-medium transition",
                        statusFilter === k
                          ? "bg-surface-container-lowest text-primary shadow-sm"
                          : "text-on-surface-variant hover:text-on-surface",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <Select
                  aria-label="排序方式"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as StudentSortKey)}
                  className="h-8 w-36 text-xs"
                >
                  <option value="studyDesc">学习时长降序</option>
                  <option value="actionsDesc">答题量降序</option>
                  <option value="inactiveFirst">未学习优先</option>
                  <option value="studentNoAsc">学号升序</option>
                </Select>

                <div className="relative w-44">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant/60" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜姓名或学号"
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>学号</TableHead>
                    <TableHead>姓名</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>学习时长</TableHead>
                    <TableHead>练习 / 考试</TableHead>
                    <TableHead>自主刷题</TableHead>
                    <TableHead>最近活跃</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="py-10 text-center text-on-surface-variant">
                        暂无匹配的学生记录
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredStudents.map((s) => (
                      <TableRow
                        key={s.studentId}
                        onClick={() => setSelectedStudent(s)}
                        className={cn(
                          "cursor-pointer",
                          !s.active && "opacity-70",
                        )}
                      >
                        <TableCell className="tabular-nums text-on-surface-variant">
                          {s.studentNo}
                        </TableCell>
                        <TableCell className="font-medium text-on-surface">{s.name}</TableCell>
                        <TableCell>
                          <Badge variant={s.active ? "success" : "neutral"}>
                            {s.active ? "已学习" : "未学习"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium tabular-nums text-on-surface">
                          {formatDuration(s.totalStudySec)}
                        </TableCell>
                        <TableCell className="tabular-nums text-on-surface-variant">
                          {s.examAttemptCount > 0 ? (
                            <span>
                              {s.examAttemptCount} 次
                              {s.avgExamScorePct !== null ? ` · 均分 ${s.avgExamScorePct}%` : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums text-on-surface-variant">
                          {s.practiceCount > 0 ? (
                            <span>
                              {s.practiceCount} 题
                              {s.practiceAccuracy !== null
                                ? ` · 正确率 ${s.practiceAccuracy}%`
                                : ""}
                            </span>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell className="tabular-nums text-on-surface-variant">
                          {s.lastActiveAt ? formatDateTime(s.lastActiveAt) : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="inline-flex items-center gap-0.5 text-sm font-medium text-primary">
                            查看记录
                            <ChevronRight className="size-3.5" />
                          </span>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </>
      ) : null}

      {/* 右侧抽屉：学生练习时间线 */}
      <Dialog open={!!selectedStudent} onOpenChange={(o) => !o && setSelectedStudent(null)}>
        <DialogContent className="!left-auto !right-0 !top-0 flex h-[100dvh] w-full max-w-xl !translate-x-0 !translate-y-0 flex-col gap-4 overflow-y-auto rounded-none sm:rounded-l-2xl">
          <DialogHeader>
            <DialogTitle>
              {selectedStudent?.name}{" "}
              <span className="font-normal text-on-surface-variant">
                · {selectedStudent?.studentNo}
              </span>
            </DialogTitle>
          </DialogHeader>

          {timelineLoading && (
            <div className="flex flex-col gap-3 py-4">
              <Skeleton className="h-16 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-24 rounded-xl" />
            </div>
          )}

          {timelineError && (
            <div className="rounded-xl bg-danger-container p-4 text-sm text-danger">
              {timelineError}
            </div>
          )}

          {timelineData && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-surface-container-low p-3 text-center">
                <div>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {formatDuration(timelineData.summary.totalStudySec)}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">累计学习</p>
                </div>
                <div>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {timelineData.summary.examAttemptCount} 次
                  </p>
                  <p className="text-[11px] text-on-surface-variant">练习/考试</p>
                </div>
                <div>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {timelineData.summary.practiceCount} 题
                    {timelineData.summary.practiceAccuracy !== null
                      ? ` (${timelineData.summary.practiceAccuracy}%)`
                      : ""}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">自主刷题</p>
                </div>
              </div>

              <p className="text-xs text-on-surface-variant">
                {timelineData.student.className} · {timelineData.rangeInfo.label}
              </p>

              {timelineData.timeline.length === 0 ? (
                <div className="rounded-xl border border-dashed border-outline-variant p-8 text-center text-sm text-on-surface-variant">
                  该学生在所选时间范围内暂无练习或刷题记录
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {timelineData.timeline.map((item) =>
                    item.kind === "EXAM" ? (
                      <div
                        key={item.id}
                        className="rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
                              <FileText className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-on-surface">
                                {item.examName}
                              </p>
                              <p className="text-xs text-on-surface-variant">
                                {item.examType === "EXAM" ? "考试" : "练习"} · {item.subjectName} · 第{" "}
                                {item.attemptNo} 次
                              </p>
                            </div>
                          </div>
                          <Badge variant={item.status === "SUBMITTED" ? "success" : "warning"}>
                            {item.status === "SUBMITTED" ? "已交卷" : "作答中"}
                          </Badge>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                          <span className="tabular-nums">
                            {formatDateTime(item.startedAt)} – {formatClock(item.endedAt)} · 用时{" "}
                            {formatDuration(item.elapsedSec)}
                          </span>
                          {item.status === "SUBMITTED" && (
                            <div className="flex items-center gap-3">
                              <span className="font-semibold tabular-nums text-on-surface">
                                {fmtScore(item.score ?? 0)} / {fmtScore(item.maxScore)} 分
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setOnlyWrongInAttempt(false);
                                  setAttemptTarget({
                                    examId: item.examId,
                                    examName: item.examName,
                                    attemptId: item.attemptId,
                                    studentId: timelineData.student.id,
                                    studentName: timelineData.student.name,
                                    studentNo: timelineData.student.studentNo,
                                  });
                                }}
                              >
                                查看答卷
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div
                        key={item.id}
                        className="rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-4"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success-container/50 text-success">
                              <Sparkles className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-on-surface">
                                {item.bankName}
                              </p>
                              <p className="text-xs text-on-surface-variant">
                                自主刷题 · {item.subjectName}
                              </p>
                            </div>
                          </div>
                          <Badge variant="neutral">正确率 {item.accuracy}%</Badge>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
                          <span className="tabular-nums">
                            {formatDateTime(item.startedAt)} – {formatClock(item.endedAt)} · 活跃用时{" "}
                            {formatDuration(item.durationSec)}
                          </span>
                          <span className="font-medium tabular-nums text-on-surface">
                            刷题 {item.questionCount} 题 · 对 {item.correctCount} 题
                          </span>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 二级弹窗：单次练习/考试答卷详情 */}
      <Dialog open={!!attemptTarget} onOpenChange={(o) => !o && setAttemptTarget(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {attemptTarget?.examName} — {attemptTarget?.studentName}
              <span className="ml-2 text-sm font-normal text-on-surface-variant">
                {attemptTarget?.studentNo}
              </span>
            </DialogTitle>
          </DialogHeader>

          {attemptLoading && (
            <div className="py-10 text-center text-sm text-on-surface-variant">加载答卷中…</div>
          )}
          {attemptError && (
            <div className="rounded-xl bg-danger-container p-4 text-sm text-danger">
              {attemptError}
            </div>
          )}

          {attemptDetail && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold text-on-surface">
                    {fmtScore(attemptDetail.score)} / {fmtScore(attemptDetail.maxScore)} 分
                  </span>
                  <span className="text-on-surface-variant">第 {attemptDetail.attemptNo} 次</span>
                  <span className="text-on-surface-variant">
                    用时 {formatDuration(attemptDetail.elapsedSec)}
                  </span>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-surface-container p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setOnlyWrongInAttempt(false)}
                    className={cn(
                      "rounded-md px-2 py-1 font-medium",
                      !onlyWrongInAttempt
                        ? "bg-surface-container-lowest text-primary shadow-sm"
                        : "text-on-surface-variant",
                    )}
                  >
                    全部 ({attemptDetail.questions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyWrongInAttempt(true)}
                    className={cn(
                      "rounded-md px-2 py-1 font-medium",
                      onlyWrongInAttempt
                        ? "bg-surface-container-lowest text-primary shadow-sm"
                        : "text-on-surface-variant",
                    )}
                  >
                    错题 ({attemptDetail.questions.filter((q) => !q.isCorrect).length})
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {attemptDetail.questions
                  .filter((q) => !onlyWrongInAttempt || !q.isCorrect)
                  .map((q) => (
                    <AttemptQuestionCard key={q.id} q={q} />
                  ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AttemptQuestionCard({ q }: { q: StudentAttemptDetail["questions"][number] }) {
  function renderAns(val: unknown) {
    if (val == null) return "未作答";
    if (q.type === "FILL_BLANK") {
      const arr = val as unknown[];
      if (!arr.length) return "未作答";
      return arr
        .map((v, i) => `空${i + 1}: ${Array.isArray(v) ? v.join(" / ") : String(v || "（未填）")}`)
        .join("，");
    }
    const arr = val as string[];
    if (!arr.length) return "未作答";
    if (q.type === "TRUE_FALSE") return arr[0] === "T" ? "正确" : "错误";
    return arr.join("、");
  }

  return (
    <div
      className={cn(
        "rounded-xl border p-3.5",
        q.isCorrect
          ? "border-success/25 bg-success-container/20"
          : "border-danger/25 bg-danger-container/20",
      )}
    >
      <div className="flex items-start gap-2.5">
        <span
          className={cn(
            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
            q.isCorrect ? "bg-success text-white" : "bg-danger text-white",
          )}
        >
          {q.isCorrect ? <CheckCircle2 className="size-3.5" /> : <X className="size-3.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-on-surface-variant">
            <span>
              {q.order}. {TYPE_LABEL[q.type] ?? q.type}
            </span>
            <span
              className={cn(
                "ml-auto font-medium",
                q.isCorrect ? "text-success" : "text-danger",
              )}
            >
              {q.isCorrect ? `+${fmtScore(q.scoreGot)}` : `0/${fmtScore(q.score)}`} 分
            </span>
          </div>
          <p className="mt-1 text-sm text-on-surface">
            {q.stem.replace(/_{4}|\{\{\d+\}\}/g, "____")}
          </p>
          <p className="mt-1.5 text-xs">
            <span className="text-on-surface-variant">该生答案：</span>
            <span className={q.isCorrect ? "text-success" : "text-danger"}>
              {renderAns(q.chosen)}
            </span>
          </p>
          {!q.isCorrect && (
            <p className="mt-0.5 text-xs">
              <span className="text-on-surface-variant">正确答案：</span>
              <span className="text-success">{renderAns(q.answer)}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
