"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  BookOpen,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { DropdownMenu, type DropdownItem } from "@/components/arc/dropdown-menu/dropdown-menu";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { Progress } from "@/components/arc/progress/progress";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import { formatDeltaPercent } from "@/components/teacher/monitor/formatters";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import type {
  DashboardRangePreset,
  TeacherDashboardData,
} from "@/lib/teacher-dashboard";
import styles from "./dashboard-workspace.module.css";

const RAIL_IDLE_MS = 5000;

const RANGE_OPTIONS: Array<{ value: DashboardRangePreset; label: string }> = [
  { value: "today", label: "今日" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
];

function formatUpdatedClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDeadlineHint(
  deadlineIso: string | null,
  referenceMs: number,
): { text: string; urgent: boolean } {
  if (!deadlineIso) {
    return { text: "不限截止", urgent: false };
  }
  const targetMs = new Date(deadlineIso).getTime();
  const diffMs = targetMs - referenceMs;
  if (diffMs <= 0) {
    return { text: "即将截止", urgent: true };
  }
  if (diffMs < 60 * 60 * 1000) {
    const mins = Math.max(1, Math.ceil(diffMs / 60_000));
    return { text: `剩 ${mins} 分钟`, urgent: true };
  }
  if (diffMs <= 24 * 60 * 60 * 1000) {
    const hours = Math.ceil(diffMs / 3_600_000);
    return { text: `剩 ${hours} 小时`, urgent: true };
  }
  if (diffMs <= 48 * 60 * 60 * 1000) {
    const days = Math.ceil(diffMs / 86_400_000);
    return { text: `剩 ${days} 天`, urgent: true };
  }
  const formatted = new Date(deadlineIso).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return { text: `${formatted} 截止`, urgent: false };
}

export function DashboardWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  initialData,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  initialData: TeacherDashboardData;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [data, setData] = useState<TeacherDashboardData>(initialData);
  const [range, setRange] = useState<DashboardRangePreset>(initialData.rangeInfo.range);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const wakeRail = useCallback(() => {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || mobileNavOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, mobileNavOpen, railActivityTick]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const loadDashboard = useCallback(
    async (
      targetRange: DashboardRangePreset,
      options?: { manual?: boolean; showToastOnError?: boolean },
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      if (options?.manual) setRefreshing(true);
      setErrorMessage(null);

      try {
        const res = await fetch(`/api/teacher/dashboard?range=${encodeURIComponent(targetRange)}`, {
          signal: controller.signal,
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "无法加载仪表盘数据");
        }
        setData(json.data as TeacherDashboardData);
        if (options?.manual) {
          toast({ type: "success", title: "数据已更新" });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "无法加载仪表盘数据";
        setErrorMessage(msg);
        if (options?.showToastOnError) {
          toast({ type: "error", title: msg });
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [toast],
  );

  function handleRangeChange(next: string) {
    const nextRange = next as DashboardRangePreset;
    if (nextRange === range && !errorMessage) return;
    setRange(nextRange);

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (nextRange === "7d") {
        sp.delete("range");
      } else {
        sp.set("range", nextRange);
      }
      const qs = sp.toString();
      const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
      window.history.replaceState(null, "", nextUrl);
    }

    void loadDashboard(nextRange, { showToastOnError: true });
  }

  function handleMobileScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;
    setShowBackToTop(top > 180);

    if (mobileNavOpen) return;
    if (delta > 8 && top > 24) {
      setRailCollapsed(true);
    } else if (delta < -8 || top <= 16) {
      setRailCollapsed(false);
      setRailActivityTick((t) => t + 1);
    }
  }

  function scrollToTop() {
    mobileScrollRef.current?.scrollTo({
      top: 0,
      behavior: reduced ? "auto" : "smooth",
    });
    wakeRail();
  }

  const { summary, ongoingExams, hasMoreOngoingExams, classes, trendLabels, generatedAtMs } = data;

  const accuracyContext = useMemo(() => {
    const parts: string[] = [];
    if (summary.avgExamScorePct !== null) {
      parts.push(`考试 ${Math.round(summary.avgExamScorePct)}%`);
    }
    if (summary.practiceAccuracyPct !== null) {
      parts.push(`刷题 ${Math.round(summary.practiceAccuracyPct)}%`);
    }
    return parts.length > 0 ? parts.join(" · ") : "当前周期暂无作答数据";
  }, [summary.avgExamScorePct, summary.practiceAccuracyPct]);

  const ongoingContext = useMemo(() => {
    if (summary.ongoingExamCount === 0) {
      return "当前无进行中任务";
    }
    if (summary.totalPendingSubmissions > 0) {
      return `尚有 ${summary.totalPendingSubmissions} 人次待交卷`;
    }
    return "进行中任务均已交齐";
  }, [summary.ongoingExamCount, summary.totalPendingSubmissions]);

  const moreCreateItems: DropdownItem[] = useMemo(
    () => [
      {
        label: "新建试卷",
        icon: <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden={true} />,
        onSelect: () => router.push(teacherRoutes.newPaper()),
      },
      {
        label: "新建题库",
        icon: <BookOpen size={16} strokeWidth={1.75} aria-hidden={true} />,
        onSelect: () => router.push(teacherRoutes.banks()),
      },
      {
        label: "管理班级",
        icon: <Users size={16} strokeWidth={1.75} aria-hidden={true} />,
        separatorBefore: true,
        onSelect: () => router.push(teacherRoutes.classes()),
      },
    ],
    [router],
  );

  const mobileRailItems = useMemo<FloatingButtonGroupItem[]>(
    () => [
      {
        id: "nav",
        label: mobileNavOpen ? "关闭功能切换" : "切换功能区",
        icon: <IconMorph name="menu" state={mobileNavOpen} size={20} strokeWidth={1.75} />,
        pressed: mobileNavOpen,
        onSelect: () => {
          setMobileNavOpen((open) => !open);
          wakeRail();
        },
      },
      {
        id: "refresh",
        label: refreshing ? "正在更新数据" : "刷新数据",
        icon: <RefreshCw size={20} strokeWidth={1.75} aria-hidden={true} />,
        disabled: refreshing,
        onSelect: () => {
          wakeRail();
          void loadDashboard(range, { manual: true, showToastOnError: true });
        },
      },
      {
        id: "publish",
        label: "发布考试",
        icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
        onSelect: () => router.push(teacherRoutes.newExam()),
      },
    ],
    [mobileNavOpen, refreshing, wakeRail, loadDashboard, range, router],
  );

  const sparkRangeLabel = range === "30d" ? "近 14 天" : "近 7 天";

  const mainContent = (
    <div className={styles.mainStack} data-loading={loading ? "true" : undefined}>
      {errorMessage && (
        <Alert
          tone="danger"
          title="无法刷新仪表盘数据"
          onDismiss={() => setErrorMessage(null)}
        >
          <span>{errorMessage}</span>
          <div className={styles.errorActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard(range, { manual: true })}
            >
              重试
            </Button>
          </div>
        </Alert>
      )}

      {/* 顶部 4 张全局脉搏指标 */}
      <section className={styles.kpiGrid} aria-label="全授课班核心指标" aria-busy={loading}>
        <MetricCard
          label="全班活跃率"
          value={Math.round(summary.activeRate)}
          suffix="%"
          context={
            summary.totalStudents > 0
              ? `${summary.activeStudents}/${summary.totalStudents} 名在籍学生`
              : "尚未关联授课班级"
          }
          change={formatDeltaPercent(summary.comparison.activeRateDeltaPct)}
        />
        <MetricCard
          label="学习作答量"
          value={summary.totalActions}
          suffix=" 次"
          context={`考练 ${summary.totalExamAttempts} 次 · 刷题 ${summary.totalPracticeAnswers} 题`}
          change={formatDeltaPercent(summary.comparison.totalActionsDeltaPct)}
        />
        <MetricCard
          label="综合正确率"
          value={
            summary.overallAccuracyPct !== null ? Math.round(summary.overallAccuracyPct) : 0
          }
          suffix="%"
          context={accuracyContext}
          change={formatDeltaPercent(summary.comparison.overallAccuracyDeltaPct)}
        />
        <MetricCard
          label="进行中任务"
          value={summary.ongoingExamCount}
          suffix=" 场"
          context={ongoingContext}
          change={summary.dueSoonCount > 0 ? `${summary.dueSoonCount} 场临近截止` : undefined}
        />
      </section>

      {/* 主体双列区 */}
      <section className={styles.mainGrid} aria-label="教学任务与各班学情">
        {/* 左栏：进行中任务 */}
        <article className={styles.panel} aria-label="进行中任务">
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>进行中任务</h2>
            <Link href={teacherRoutes.exams()} prefetch={false} className={styles.panelLink}>
              <span>查看全部</span>
              <ChevronRight size={14} strokeWidth={1.75} aria-hidden={true} />
            </Link>
          </div>

          <div className={styles.panelBody}>
            {ongoingExams.length === 0 ? (
              <div className={styles.emptyWrap}>
                <EmptyState
                  icon={<FileText size={22} strokeWidth={1.5} />}
                  title="暂无进行中任务"
                  description="当前没有进行中的考试或练习，可以从试卷库或题库快速发布。"
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => router.push(teacherRoutes.newExam())}
                    >
                      发布新任务
                    </Button>
                  }
                />
              </div>
            ) : (
              <>
                <div className={styles.rowList}>
                  {ongoingExams.map((exam) => {
                    const deadlineHint = formatDeadlineHint(exam.deadline, generatedAtMs);
                    const classSummary = exam.classNames.join("、") || "未关联班级";
                    const typeLabel = exam.type === "EXAM" ? "考试" : "练习";

                    return (
                      <Link
                        key={exam.id}
                        href={teacherRoutes.examStats(exam.id)}
                        prefetch={false}
                        className={styles.examRow}
                      >
                        <div className={styles.examTop}>
                          <div className={styles.examTitleWrap}>
                            <span
                              className={styles.subjectDot}
                              style={{ backgroundColor: exam.subjectColor }}
                              aria-hidden="true"
                            />
                            <span className={styles.examTitle} title={exam.name}>
                              {exam.name}
                            </span>
                          </div>
                          <span
                            className={styles.deadlineHint}
                            data-urgent={deadlineHint.urgent ? "true" : undefined}
                          >
                            {deadlineHint.text}
                          </span>
                        </div>

                        <div className={styles.examMeta}>
                          <span className={styles.examMetaText} title={classSummary}>
                            {typeLabel} · {exam.subjectName} · {classSummary}
                          </span>
                          {exam.avgScorePct !== null && (
                            <span className={styles.examAvgScore}>
                              均分 {Math.round(exam.avgScorePct)}%
                            </span>
                          )}
                        </div>

                        <div className={styles.examProgress}>
                          <Progress
                            value={exam.submittedStudentCount}
                            max={Math.max(1, exam.expectedStudentCount)}
                            label={`已交 ${exam.submittedStudentCount}/${exam.expectedStudentCount} 人`}
                            showValue
                          />
                        </div>
                      </Link>
                    );
                  })}
                </div>
                {hasMoreOngoingExams && (
                  <div className={styles.panelFooterNote}>
                    共 {summary.ongoingExamCount} 场进行中任务，以上按即将截止优先展示前 6 场。
                  </div>
                )}
              </>
            )}
          </div>
        </article>

        {/* 右栏：各班学情速览 */}
        <article className={styles.panel} aria-label="各班学情速览">
          <div className={styles.panelHeader}>
            <h2 className={styles.panelTitle}>各班学情速览</h2>
            <Link href={teacherRoutes.monitor()} prefetch={false} className={styles.panelLink}>
              <span>学情监控</span>
              <ChevronRight size={14} strokeWidth={1.75} aria-hidden={true} />
            </Link>
          </div>

          <div className={styles.panelBody}>
            {classes.length === 0 ? (
              <div className={styles.emptyWrap}>
                <EmptyState
                  icon={<Users size={22} strokeWidth={1.5} />}
                  title="暂无授课班级"
                  description="前往班级管理创建班级或加入已有班级后，即可查看各班学情。"
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => router.push(teacherRoutes.classes())}
                    >
                      前往班级管理
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className={styles.rowList}>
                {classes.map((cls) => {
                  const needsAttention = cls.studentCount > 0 && cls.activeRate < 40;
                  const sparkTone =
                    cls.activeRate >= 60
                      ? "success"
                      : cls.activeRate >= 30
                        ? "accent"
                        : "warning";
                  const rateText =
                    cls.studentCount > 0
                      ? needsAttention
                        ? `活跃 ${Math.round(cls.activeRate)}% · 偏低`
                        : `活跃 ${Math.round(cls.activeRate)}%`
                      : "暂无学生";

                  return (
                    <Link
                      key={cls.classId}
                      href={teacherRoutes.monitorByClass(cls.classId, range)}
                      prefetch={false}
                      className={styles.classRow}
                    >
                      <div className={styles.classInfo}>
                        <div className={styles.classHead}>
                          <span className={styles.className} title={cls.className}>
                            {cls.className}
                          </span>
                          <span
                            className={styles.classRate}
                            data-attention={needsAttention ? "true" : undefined}
                          >
                            {rateText}
                          </span>
                        </div>
                        <span className={styles.classMeta}>
                          活跃 {cls.activeStudentCount}/{cls.studentCount} 人 · 正确率{" "}
                          {cls.overallAccuracyPct !== null
                            ? `${Math.round(cls.overallAccuracyPct)}%`
                            : "暂无"}
                        </span>
                      </div>

                      <div className={styles.classRight}>
                        <div className={styles.sparkWrap}>
                          <Sparkline
                            label={sparkRangeLabel}
                            data={cls.dailyActiveCounts}
                            labels={trendLabels}
                            tone={sparkTone}
                            width={120}
                            height={34}
                            area
                            interactive={false}
                          />
                        </div>
                        <ChevronRight
                          size={16}
                          strokeWidth={1.75}
                          className={styles.rowChevron}
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="dashboard"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.headerTopRow}>
            <div className={styles.titleGroup}>
              <h1 className={styles.pageTitle}>仪表盘</h1>
              <div className={styles.mobileSubMeta}>
                <span>{data.rangeInfo.label}</span>
                <span aria-hidden="true">·</span>
                <span>更新于 {formatUpdatedClock(generatedAtMs)}</span>
              </div>
            </div>

            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>

            <div className={styles.desktopControls}>
              <span className={styles.updatedMeta}>
                更新于 {formatUpdatedClock(generatedAtMs)}
              </span>

              <SegmentedControl
                label="统计周期"
                value={range}
                onValueChange={handleRangeChange}
                options={RANGE_OPTIONS}
              />

              <DropdownMenu label="更多新建" items={moreCreateItems} />

              <Button type="button" onClick={() => router.push(teacherRoutes.newExam())}>
                <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>发布考试</span>
              </Button>
            </div>
          </div>

          <div className={styles.mobileRangeWrap}>
            <SegmentedControl
              label="统计周期"
              fullWidth
              value={range}
              onValueChange={handleRangeChange}
              options={RANGE_OPTIONS}
            />
          </div>
        </header>

        {isDesktop ? (
          mainContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="仪表盘内容区"
            onScroll={handleMobileScroll}
          >
            {mainContent}
          </ScrollArea>
        )}
      </div>

      {/* 移动端右下角拇指热区悬浮控制区 */}
      <div
        className={styles.floatingRail}
        onPointerEnter={() => setRailHovering(true)}
        onPointerLeave={() => setRailHovering(false)}
        onFocus={() => setRailActivityTick((t) => t + 1)}
      >
        <AnimatePresence>
          {!isDesktop && showBackToTop && !mobileNavOpen && (
            <m.button
              key="dashboard-back-to-top"
              type="button"
              className={`${styles.floatingRailLayer} ${styles.circleFab}`}
              aria-label="回到顶部"
              onClick={scrollToTop}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.78, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      scale: 0.78,
                      y: 10,
                      transition: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.exit],
                      },
                    }
              }
              transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
            >
              <ArrowUp size={20} strokeWidth={1.75} aria-hidden={true} />
            </m.button>
          )}
        </AnimatePresence>

        <AnimatePresence mode="popLayout" initial={false}>
          {railCollapsed && !mobileNavOpen ? (
            <m.button
              key="dashboard-rail-collapsed"
              type="button"
              className={`${styles.floatingRailLayer} ${styles.circleFab}`}
              aria-label="展开快捷操作栏"
              onClick={wakeRail}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.82 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      scale: 0.82,
                      transition: {
                        duration: motionTokens.duration.instant,
                        ease: [...motionTokens.ease.exit],
                      },
                    }
              }
              transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
            >
              <IconMorph name="menu" state={false} size={20} strokeWidth={1.75} />
            </m.button>
          ) : (
            <m.div
              key="dashboard-rail-expanded"
              className={styles.floatingRailLayer}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      scale: 0.88,
                      y: 12,
                      transition: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.exit],
                      },
                    }
              }
              transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
            >
              <FloatingButtonGroup
                label="仪表盘快捷操作栏"
                variant="floating"
                size="md"
                orientation="vertical"
                iconOnly
                tooltipSide="left"
                className={styles.mobileFloatingTray}
                items={mobileRailItems}
              />
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </TeacherShell>
  );
}
