"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { Timeline, type TimelineEvent } from "@/components/arc/timeline/timeline";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import type { StudentAttemptDetail } from "@/lib/stats";
import type {
  MonitorSubjectOption,
  StudentMonitorTimeline,
  StudentTimelineRangePreset,
} from "@/lib/teacher-monitor";
import {
  formatClock,
  formatDateTime,
  formatDuration,
  formatScore,
} from "./formatters";
import styles from "./student-monitor-panel.module.css";

export type StudentMonitorTarget = {
  studentId: number;
  studentNo: string;
  name: string;
  active?: boolean;
};

type AttemptTarget = {
  examId: number;
  examName: string;
  attemptId: number;
};

const PANEL_RANGE_OPTIONS: Array<{ value: StudentTimelineRangePreset; label: string }> = [
  { value: "today", label: "今天" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
  { value: "all", label: "全部" },
];

function formatStudentAnswer(type: string, val: unknown, isAnswer: boolean): string {
  if (val == null) return "未作答";
  if (type === "FILL_BLANK") {
    const arr = Array.isArray(val) ? val : [];
    if (arr.length === 0) return "未作答";
    return arr
      .map((slot, i) => {
        if (isAnswer) {
          const text = Array.isArray(slot) ? slot.join(" / ") : String(slot ?? "");
          return `空${i + 1}: ${text || "（空）"}`;
        }
        const text =
          typeof slot === "string"
            ? slot
            : Array.isArray(slot)
              ? String(slot[0] ?? "")
              : "";
        return `空${i + 1}: ${text || "（未填）"}`;
      })
      .join("；");
  }
  const arr = Array.isArray(val) ? (val as string[]) : [];
  if (arr.length === 0) return "未作答";
  if (type === "TRUE_FALSE") return arr[0] === "T" ? "正确" : "错误";
  return arr.join("、");
}

function StudentPanelBody({
  student,
  classId,
  subjectKey,
  range,
  startDate,
  endDate,
  initialNowMs,
  allowFilters,
}: {
  student: StudentMonitorTarget;
  classId: number;
  subjectKey: string;
  range: StudentTimelineRangePreset;
  startDate: string;
  endDate: string;
  initialNowMs: number;
  allowFilters: boolean;
}) {
  const reduced = useReducedMotion() ?? false;
  const [activeRange, setActiveRange] = useState<StudentTimelineRangePreset>(range);
  const [activeSubjectKey, setActiveSubjectKey] = useState<string>(subjectKey);
  const [availableSubjects, setAvailableSubjects] = useState<MonitorSubjectOption[]>([]);

  const effectiveRange = allowFilters ? activeRange : range;
  const effectiveSubjectKey = allowFilters ? activeSubjectKey : subjectKey;

  const [timelineLoading, setTimelineLoading] = useState(true);
  const [timelineData, setTimelineData] = useState<StudentMonitorTimeline | null>(null);
  const [timelineError, setTimelineError] = useState<string | null>(null);
  const [timelineTick, setTimelineTick] = useState(0);
  const [clockNowMs, setClockNowMs] = useState(initialNowMs);

  const [attemptTarget, setAttemptTarget] = useState<AttemptTarget | null>(null);
  const [attemptLoading, setAttemptLoading] = useState(false);
  const [attemptDetail, setAttemptDetail] = useState<StudentAttemptDetail | null>(null);
  const [attemptError, setAttemptError] = useState<string | null>(null);
  const [attemptViewMode, setAttemptViewMode] = useState<"wrong" | "all">("wrong");
  const [attemptTick, setAttemptTick] = useState(0);

  // 每分钟更新参考时间戳，让 Timeline 中的相对时间自然推进
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockNowMs((prev) => prev + 60_000);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setTimelineLoading(true);
      setTimelineError(null);
      setTimelineData(null);
      try {
        const sp = new URLSearchParams({
          classId: String(classId),
          subject: effectiveSubjectKey,
          range: effectiveRange,
          ...(effectiveRange === "custom" && startDate && endDate
            ? { startDate, endDate }
            : {}),
        });
        const res = await fetch(
          `/api/teacher/monitor/students/${student.studentId}?${sp.toString()}`,
          { signal: controller.signal },
        );
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载学生学习记录失败");
        }
        const data = json.data as StudentMonitorTimeline;
        setTimelineData(data);
        if (Array.isArray(data.subjects)) {
          setAvailableSubjects(data.subjects);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setTimelineError(err instanceof Error ? err.message : "加载学生学习记录失败");
      } finally {
        if (!controller.signal.aborted) {
          setTimelineLoading(false);
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [student.studentId, classId, effectiveSubjectKey, effectiveRange, startDate, endDate, timelineTick]);

  useEffect(() => {
    if (!attemptTarget) return;
    const controller = new AbortController();
    async function loadAttempt() {
      setAttemptLoading(true);
      setAttemptError(null);
      setAttemptDetail(null);
      try {
        const res = await fetch(
          `/api/exams/${attemptTarget!.examId}/students/${student.studentId}?attemptId=${attemptTarget!.attemptId}`,
          { signal: controller.signal },
        );
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载答卷详情失败");
        }
        setAttemptDetail(json.data as StudentAttemptDetail);
      } catch (err) {
        if (controller.signal.aborted) return;
        setAttemptError(err instanceof Error ? err.message : "加载答卷详情失败");
      } finally {
        if (!controller.signal.aborted) {
          setAttemptLoading(false);
        }
      }
    }
    void loadAttempt();
    return () => controller.abort();
  }, [attemptTarget, student.studentId, attemptTick]);

  const timelineEvents = useMemo<TimelineEvent[]>(() => {
    if (!timelineData) return [];
    return timelineData.timeline.map((item) => {
      if (item.kind === "EXAM") {
        const typeLabel = item.examType === "EXAM" ? "考试" : "练习";
        const scorePart =
          item.status === "SUBMITTED"
            ? `已交卷 · ${formatScore(item.score ?? 0)} / ${formatScore(item.maxScore)} 分`
            : "作答中";
        return {
          id: item.id,
          at: item.endedAt,
          title: item.examName,
          meta: `${typeLabel} · ${item.subjectName} · 第 ${item.attemptNo} 次 · ${scorePart}`,
          tone: item.status === "SUBMITTED" ? "success" : "neutral",
          icon: <FileText size={14} strokeWidth={1.75} aria-hidden={true} />,
          detail: (
            <div className={styles.detailBox}>
              <div className={styles.detailMeta}>
                <span>
                  {formatDateTime(item.startedAt)} - {formatClock(item.endedAt)}
                </span>
                <span>用时 {formatDuration(item.elapsedSec)}</span>
              </div>
              {item.status === "SUBMITTED" && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setAttemptViewMode("wrong");
                    setAttemptTarget({
                      examId: item.examId,
                      examName: item.examName,
                      attemptId: item.attemptId,
                    });
                  }}
                >
                  查看答卷
                </Button>
              )}
            </div>
          ),
        };
      }

      return {
        id: item.id,
        at: item.endedAt,
        title: item.bankName,
        meta: `自主刷题 · ${item.subjectName} · ${item.questionCount} 题 · 正确率 ${item.accuracy}%`,
        tone: item.accuracy >= 80 ? "success" : "neutral",
        icon: <Sparkles size={14} strokeWidth={1.75} aria-hidden={true} />,
        detail: (
          <div className={styles.detailBox}>
            <div className={styles.detailMeta}>
              <span>
                {formatDateTime(item.startedAt)} - {formatClock(item.endedAt)}
              </span>
              <span>活跃用时 {formatDuration(item.durationSec)}</span>
            </div>
            <span className={styles.detailStrong}>
              做对 {item.correctCount} / {item.questionCount} 题
            </span>
          </div>
        ),
      };
    });
  }, [timelineData]);

  const subjectOptions = useMemo(
    () => [
      { value: "all", label: "全部课程" },
      ...availableSubjects.map((s) => ({ value: s.key, label: s.name })),
    ],
    [availableSubjects],
  );

  const selectedSubjectName = useMemo(() => {
    if (!timelineData || timelineData.selectedSubjectKey === "all") return null;
    return (
      timelineData.subjects?.find((s) => s.key === timelineData.selectedSubjectKey)?.name ?? null
    );
  }, [timelineData]);

  const wrongQuestions = useMemo(
    () => (attemptDetail ? attemptDetail.questions.filter((q) => !q.isCorrect) : []),
    [attemptDetail],
  );
  const visibleQuestions = useMemo(() => {
    if (!attemptDetail) return [];
    return attemptViewMode === "wrong" ? wrongQuestions : attemptDetail.questions;
  }, [attemptDetail, attemptViewMode, wrongQuestions]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      {attemptTarget ? (
        <m.div
          key={`attempt-${attemptTarget.attemptId}`}
          className={styles.panelWrap}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  x: 12,
                  transition: {
                    duration: motionTokens.duration.exit,
                    ease: [...motionTokens.ease.exit],
                  },
                }
          }
          transition={
            reduced
              ? { duration: motionTokens.duration.instant }
              : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
          }
        >
          <div className={styles.attemptHead}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setAttemptTarget(null)}
            >
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>返回时间线</span>
            </Button>
            <h3 className={styles.attemptTitle}>{attemptTarget.examName}</h3>
          </div>

          {attemptLoading && (
            <div className={styles.skeletonList} aria-label="正在加载答卷详情">
              <Skeleton lines={2} label="正在加载答卷摘要" />
              <Skeleton lines={3} label="正在加载题目作答" />
              <Skeleton lines={3} label="正在加载题目作答" />
            </div>
          )}

          {attemptError && (
            <div className={styles.panelWrap}>
              <Alert tone="danger" title="无法加载学生答卷">
                {attemptError}
              </Alert>
              <div className={styles.retryRow}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAttemptTick((t) => t + 1)}
                >
                  <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>重试加载</span>
                </Button>
              </div>
            </div>
          )}

          {attemptDetail && (
            <>
              <div className={styles.attemptSummaryBox}>
                <span className={styles.attemptScore}>
                  {formatScore(attemptDetail.score)} / {formatScore(attemptDetail.maxScore)} 分
                </span>
                <span className={styles.attemptMeta}>第 {attemptDetail.attemptNo} 次作答</span>
                <span className={styles.attemptMeta}>
                  用时 {formatDuration(attemptDetail.elapsedSec)}
                </span>
                <span className={styles.attemptMeta}>
                  错题 {wrongQuestions.length} / {attemptDetail.questions.length} 题
                </span>
              </div>

              <SegmentedControl
                label="答卷题目筛选"
                fullWidth
                value={attemptViewMode}
                onValueChange={(next) => setAttemptViewMode(next as "wrong" | "all")}
                options={[
                  { value: "wrong", label: `仅看错题（${wrongQuestions.length}）` },
                  { value: "all", label: `全部题目（${attemptDetail.questions.length}）` },
                ]}
              />

              {visibleQuestions.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 size={20} strokeWidth={1.75} aria-hidden={true} />}
                  title="全部答对，暂无错题"
                  description="切换到全部题目可逐题核对作答记录。"
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setAttemptViewMode("all")}
                    >
                      查看全部题目
                    </Button>
                  }
                />
              ) : (
                <div className={styles.questionList}>
                  {visibleQuestions.map((q) => (
                    <div
                      key={q.id}
                      className={styles.questionItem}
                      data-correct={q.isCorrect ? "true" : "false"}
                    >
                      <div className={styles.questionHead}>
                        <span className={styles.questionHeadLeft}>
                          <span
                            className={styles.statusIcon}
                            data-correct={q.isCorrect ? "true" : "false"}
                            aria-hidden="true"
                          >
                            {q.isCorrect ? (
                              <CheckCircle2 size={16} strokeWidth={1.75} />
                            ) : (
                              <XCircle size={16} strokeWidth={1.75} />
                            )}
                          </span>
                          <span>
                            第 {q.order} 题 · {QUESTION_TYPE_LABELS[q.type as QType] ?? q.type}
                          </span>
                        </span>
                        <span
                          className={styles.scoreGot}
                          data-correct={q.isCorrect ? "true" : "false"}
                        >
                          {q.isCorrect ? `+${formatScore(q.scoreGot)}` : `0 / ${formatScore(q.score)}`}{" "}
                          分
                        </span>
                      </div>

                      <p className={styles.stemText}>
                        {q.stem.replace(/_{4}|\{\{\d+\}\}/g, "____")}
                      </p>

                      <div className={styles.answerBlock}>
                        <div>
                          <span className={styles.answerLabel}>该生答案：</span>
                          <span
                            className={styles.answerVal}
                            data-tone={q.isCorrect ? "success" : "danger"}
                          >
                            {formatStudentAnswer(q.type, q.chosen, false)}
                          </span>
                        </div>
                        {!q.isCorrect && (
                          <div>
                            <span className={styles.answerLabel}>正确答案：</span>
                            <span className={styles.answerVal} data-tone="success">
                              {formatStudentAnswer(q.type, q.answer, true)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </m.div>
      ) : (
        <m.div
          key="timeline-view"
          className={styles.panelWrap}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={
            reduced
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  x: -12,
                  transition: {
                    duration: motionTokens.duration.exit,
                    ease: [...motionTokens.ease.exit],
                  },
                }
          }
          transition={
            reduced
              ? { duration: motionTokens.duration.instant }
              : { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }
          }
        >
          {allowFilters && (
            <div className={styles.filterBar} aria-label="学情筛选">
              <SegmentedControl
                label="学习时间范围"
                fullWidth
                value={effectiveRange}
                onValueChange={(next) =>
                  setActiveRange(next as StudentTimelineRangePreset)
                }
                options={PANEL_RANGE_OPTIONS}
              />
              {availableSubjects.length >= 2 && (
                <div className={`${styles.subjectSelect} arcSrLabelField`}>
                  <Select
                    label="授课课程"
                    value={effectiveSubjectKey}
                    options={subjectOptions}
                    onValueChange={setActiveSubjectKey}
                  />
                </div>
              )}
            </div>
          )}

          {timelineLoading && (
            <div className={styles.skeletonList} aria-label="正在加载学生时间线">
              <Skeleton lines={2} label="正在加载学习摘要" />
              <Skeleton lines={3} label="正在加载学习时间线" />
              <Skeleton lines={3} label="正在加载学习时间线" />
            </div>
          )}

          {timelineError && (
            <div className={styles.panelWrap}>
              <Alert tone="danger" title="无法加载学习记录">
                {timelineError}
              </Alert>
              <div className={styles.retryRow}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setTimelineTick((t) => t + 1)}
                >
                  <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>重试加载</span>
                </Button>
              </div>
            </div>
          )}

          {timelineData && (
            <>
              <div className={styles.summaryGrid}>
                <div className={styles.summaryCell}>
                  <span className={styles.summaryVal}>
                    {formatDuration(timelineData.summary.totalStudySec)}
                  </span>
                  <span className={styles.summaryLabel}>累计学习</span>
                </div>
                <div className={styles.summaryCell}>
                  <span className={styles.summaryVal}>
                    {timelineData.summary.examAttemptCount} 次
                  </span>
                  <span className={styles.summaryLabel}>练习/考试</span>
                </div>
                <div className={styles.summaryCell}>
                  <span className={styles.summaryVal}>
                    {timelineData.summary.practiceCount} 题
                    {timelineData.summary.practiceAccuracy !== null
                      ? ` · ${timelineData.summary.practiceAccuracy}%`
                      : ""}
                  </span>
                  <span className={styles.summaryLabel}>自主刷题</span>
                </div>
              </div>

              <p className={styles.rangeLine}>
                {timelineData.student.className}
                {selectedSubjectName ? ` · ${selectedSubjectName}` : ""} ·{" "}
                {timelineData.rangeInfo.label}
              </p>

              {timelineEvents.length === 0 ? (
                <EmptyState
                  icon={<Clock size={20} strokeWidth={1.75} aria-hidden={true} />}
                  title="暂无学习活动"
                  description="该学生在当前筛选周期与课程范围内没有练习或自主刷题记录。"
                />
              ) : (
                <Timeline
                  className={styles.timelineSurface}
                  events={timelineEvents}
                  now={clockNowMs}
                  label={`${timelineData.student.name} 学习记录时间线`}
                  timeZone="Asia/Shanghai"
                  locale="zh-CN"
                  defaultExpanded={timelineEvents[0] ? [timelineEvents[0].id] : []}
                  i18n={{
                    today: "今天",
                    yesterday: "昨天",
                    updateOne: "条记录",
                    updateOther: "条记录",
                    now: "刚刚",
                    minuteUnit: "分钟",
                    hourUnit: "小时",
                  }}
                />
              )}
            </>
          )}
        </m.div>
      )}
    </AnimatePresence>
  );
}

export function StudentMonitorPanel({
  student,
  classId,
  subjectKey = "all",
  range = "30d",
  startDate = "",
  endDate = "",
  serverNowMs,
  isDesktop,
  allowFilters = false,
  onClose,
}: {
  student: StudentMonitorTarget | null;
  classId: number;
  subjectKey?: string;
  range?: StudentTimelineRangePreset;
  startDate?: string;
  endDate?: string;
  serverNowMs: number;
  isDesktop: boolean;
  allowFilters?: boolean;
  onClose: () => void;
}) {
  const renderedStudent = useDrawerItem(student);
  const title = renderedStudent
    ? `${renderedStudent.name} · ${renderedStudent.studentNo}`
    : "学生学习记录";
  const description = allowFilters
    ? "当前教师所授课程的学习轨迹与答卷明细"
    : renderedStudent?.active
      ? "学习轨迹与答卷明细"
      : "当前周期暂未参与学习";

  const body = renderedStudent ? (
    <StudentPanelBody
      key={
        allowFilters
          ? `${renderedStudent.studentId}-${classId}`
          : `${renderedStudent.studentId}-${classId}-${subjectKey}-${range}-${startDate}-${endDate}`
      }
      student={renderedStudent}
      classId={classId}
      subjectKey={subjectKey}
      range={range}
      startDate={startDate}
      endDate={endDate}
      initialNowMs={serverNowMs}
      allowFilters={allowFilters}
    />
  ) : null;

  if (isDesktop) {
    return (
      <Drawer open={student !== null} onOpenChange={(open) => !open && onClose()}>
        <DrawerContent side="right" title={title} description={description}>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <BottomSheet
      open={student !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      detents={[0.82, 0.96]}
      closeLabel="关闭"
    >
      {body}
    </BottomSheet>
  );
}
