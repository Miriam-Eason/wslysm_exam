"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Download,
  FileText,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Users,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m, useLazyMount } from "@/components/motion";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { MetricCard } from "@/components/arc/metric-card/metric-card";
import { Pagination } from "@/components/arc/pagination/pagination";
import { Progress } from "@/components/arc/progress/progress";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import {
  SortableDataTable,
  type DataColumn,
  type SortState,
} from "@/components/arc/sortable-data-table/sortable-data-table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/arc/tabs/tabs";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import type { ExamStats, QuestionStat, StudentRow } from "@/lib/stats";
import {
  CloseExamDialog,
  EditDeadlineDialog,
  ReopenExamDialog,
  formatCloseExamToast,
  type CloseExamTarget,
  type EditDeadlineTarget,
  type ReopenExamTarget,
} from "./exam-lifecycle-dialogs";
const ExportPreviewDialog = dynamic(
  () =>
    import("./export-preview-dialog").then((mod) => mod.ExportPreviewDialog),
  { ssr: false },
);
import { ScoreDistributionBoard } from "./score-distribution-board";
const StudentAttemptPanel = dynamic(
  () =>
    import("./student-attempt-panel").then((mod) => mod.StudentAttemptPanel),
  { ssr: false },
);
import {
  computeExamStatus,
  formatExamDateTime,
  isExamDeadlineExpired,
  type ExamLifecycleStatus,
} from "./types";
import styles from "./exam-stats-workspace.module.css";

const PAGE_SIZE = 20;
const RAIL_IDLE_MS = 5000;

const STATUS_LABEL: Record<ExamLifecycleStatus, string> = {
  active: "进行中",
  closed: "已结束",
  archived: "已下架归档",
};

type ExamMeta = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  deadline: string | null;
  closedAt: string | null;
  isArchived: boolean;
  paperId: number | null;
};

type StudentTableRow = StudentRow & {
  rankSort: number;
  rankLabel: string;
  scoreSort: number;
  submittedLabel: string;
};

function sortStudentTableRows(list: StudentTableRow[], sort: SortState): StudentTableRow[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  return [...list].sort((a, b) => {
    const key = sort.key;
    if (key === "rankSort") {
      return (
        (a.rankSort - b.rankSort) * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    if (key === "scoreSort") {
      return (a.scoreSort - b.scoreSort) * dir || a.rankSort - b.rankSort;
    }
    if (key === "attemptCount") {
      return (a.attemptCount - b.attemptCount) * dir || a.rankSort - b.rankSort;
    }
    if (key === "studentNo") {
      return (
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }) * dir ||
        a.rankSort - b.rankSort
      );
    }
    if (key === "submittedLabel") {
      return a.submittedLabel.localeCompare(b.submittedLabel) * dir || a.rankSort - b.rankSort;
    }
    return a.name.localeCompare(b.name, "zh-CN") * dir || a.rankSort - b.rankSort;
  });
}

function fmtScore(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function fmtPct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function accuracyTone(rate: number): "success" | "warning" | "danger" {
  if (rate >= 0.8) return "success";
  if (rate >= 0.6) return "warning";
  return "danger";
}

function QuestionAnalysisRow({ q }: { q: QuestionStat }) {
  const reduced = useReducedMotion() ?? false;
  const [expanded, setExpanded] = useState(false);
  const tone = accuracyTone(q.accuracy);
  const hasOptions = Boolean(q.optionRates && q.optionRates.length > 0);
  const correctKeys = useMemo(
    () => new Set(Array.isArray(q.answer) ? (q.answer as string[]) : []),
    [q.answer],
  );

  return (
    <div className={styles.questionRow}>
      <button
        type="button"
        className={styles.questionHeadBtn}
        data-expandable={hasOptions ? "true" : undefined}
        aria-expanded={hasOptions ? expanded : undefined}
        onClick={() => {
          if (hasOptions) setExpanded((v) => !v);
        }}
      >
        <div className={styles.questionHeadLeft}>
          <span className={styles.orderNum}>{q.order}</span>
          <div className={styles.questionMetaWrap}>
            <div className={styles.questionMeta}>
              <span>{QUESTION_TYPE_LABELS[q.type as QType] ?? q.type}</span>
              <span>·</span>
              <span>{fmtScore(q.score)} 分</span>
              {hasOptions && (
                <>
                  <span>·</span>
                  <span className={styles.expandHint}>
                    <span>{expanded ? "收起选项分布" : "展开选项分布"}</span>
                    <ChevronDown
                      size={14}
                      strokeWidth={1.75}
                      className={styles.expandChevron}
                      data-expanded={expanded ? "true" : undefined}
                      aria-hidden="true"
                    />
                  </span>
                </>
              )}
            </div>
            <p className={styles.questionStem}>{q.stem}</p>
          </div>
        </div>

        <div className={styles.accuracyRight}>
          <span className={styles.accuracyPct} data-tone={tone}>
            {fmtPct(q.accuracy)}
          </span>
          <span className={styles.accuracySub}>
            {q.correctCount}/{q.totalCount} 人对
          </span>
        </div>
      </button>

      <div className={styles.progressWrap}>
        <Progress
          label={`第 ${q.order} 题正确率`}
          value={q.correctCount}
          max={Math.max(1, q.totalCount)}
        />
      </div>

      <AnimatePresence initial={false}>
        {hasOptions && expanded && (
          <m.div
            key="options"
            className={styles.optionPanelWrap}
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={
              reduced
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    opacity: 0,
                    height: 0,
                    transition: {
                      duration: motionTokens.duration.exit,
                      ease: [...motionTokens.ease.exit],
                    },
                  }
            }
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <div className={styles.optionPanel}>
              {q.optionRates!.map((opt) => {
                const isCorrect = correctKeys.has(opt.key);
                return (
                  <div key={opt.key} className={styles.optionRow}>
                    <span
                      className={styles.optionKey}
                      data-correct={isCorrect ? "true" : undefined}
                    >
                      {opt.key}
                    </span>
                    <span className={styles.optionText} title={opt.text}>
                      {opt.text}
                    </span>
                    <div className={styles.optionBarWrap}>
                      <Progress
                        label={`选项 ${opt.key} 选择率`}
                        value={opt.count}
                        max={Math.max(1, q.totalCount)}
                      />
                    </div>
                    <span className={styles.optionCount}>
                      {opt.count} 人 ({fmtPct(opt.rate)})
                    </span>
                  </div>
                );
              })}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ExamStatsWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  exam,
  initialStats,
  serverNowIso,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  exam: ExamMeta;
  initialStats: ExamStats;
  serverNowIso: string;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);
  const paperHref = exam.paperId !== null ? teacherRoutes.paperDetail(exam.paperId) : null;

  const [examMeta, setExamMeta] = useState<ExamMeta>(exam);
  const [nowIso, setNowIso] = useState(serverNowIso);
  const [stats, setStats] = useState<ExamStats>(initialStats);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    initialStats.selectedClassId ? String(initialStats.selectedClassId) : "",
  );
  const [loadingClass, setLoadingClass] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const exportDialogMounted = useLazyMount(exportDialogOpen);
  const [closeTarget, setCloseTarget] = useState<CloseExamTarget | null>(null);
  const [reopenTarget, setReopenTarget] = useState<ReopenExamTarget | null>(null);
  const [editDeadlineTarget, setEditDeadlineTarget] = useState<EditDeadlineTarget | null>(null);

  const [studentFilter, setStudentFilter] = useState<
    "all" | "submitted" | "unsubmitted" | "failed"
  >("all");
  const [studentQuery, setStudentQuery] = useState("");
  const [studentSort, setStudentSort] = useState<SortState>({
    key: "rankSort",
    direction: "asc",
  });
  const [studentPage, setStudentPage] = useState(1);
  const [questionSort, setQuestionSort] = useState<"order" | "accuracy">("accuracy");
  const [drillStudent, setDrillStudent] = useState<StudentRow | null>(null);
  const attemptPanelMounted = useLazyMount(drillStudent !== null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileClassSheetOpen, setMobileClassSheetOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  const nowMs = useMemo(() => new Date(nowIso).getTime(), [nowIso]);
  const examStatus = computeExamStatus(examMeta, nowMs);
  const deadlineExpired = isExamDeadlineExpired(examMeta.deadline, nowMs);

  useEffect(() => {
    const syncId = window.setTimeout(() => setNowIso(new Date().toISOString()), 0);
    const timer = window.setInterval(() => setNowIso(new Date().toISOString()), 60_000);
    return () => {
      window.clearTimeout(syncId);
      window.clearInterval(timer);
    };
  }, []);

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileClassSheetOpen ||
    exportDialogOpen ||
    closeTarget !== null ||
    reopenTarget !== null ||
    editDeadlineTarget !== null ||
    drillStudent !== null;

  function wakeRail() {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, railActivityTick]);

  function handleMobileScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;
    setShowBackToTop(top > 180);

    if (anyMobileOverlayOpen) return;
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

  async function refreshStats(nextClassId: string = selectedClassId) {
    setLoadingClass(true);
    try {
      const qs = new URLSearchParams({ wrongOnly: "1" });
      if (nextClassId) qs.set("classId", nextClassId);
      const res = await fetch(`/api/exams/${examMeta.id}/stats?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "加载统计失败");
      }
      const data = json.data as ExamStats & {
        examMeta?: {
          id: number;
          name: string;
          type: "EXAM" | "PRACTICE";
          deadline: string | null;
          closedAt: string | null;
          isArchived: boolean;
          serverNowIso?: string;
        };
      };
      setStats(data);
      if (data.examMeta) {
        setExamMeta((prev) => ({
          ...prev,
          name: data.examMeta!.name,
          type: data.examMeta!.type,
          deadline: data.examMeta!.deadline,
          closedAt: data.examMeta!.closedAt,
          isArchived: data.examMeta!.isArchived,
        }));
        if (data.examMeta.serverNowIso) {
          setNowIso(data.examMeta.serverNowIso);
        }
      }
      return true;
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "加载统计失败" });
      return false;
    } finally {
      setLoadingClass(false);
    }
  }

  async function switchClass(nextClassId: string) {
    setSelectedClassId(nextClassId);
    const ok = await refreshStats(nextClassId);
    if (ok) setStudentPage(1);
  }

  function openCloseDialog(alreadyClosed = false) {
    setCloseTarget({
      id: examMeta.id,
      name: examMeta.name,
      type: examMeta.type,
      classCount: stats.classes.length,
      inProgressCount: stats.totalInProgressCount,
      alreadyClosed,
    });
  }

  async function handleReopenClick() {
    if (isExamDeadlineExpired(examMeta.deadline, nowMs)) {
      setReopenTarget({
        id: examMeta.id,
        name: examMeta.name,
        deadline: examMeta.deadline,
      });
      return;
    }
    setReopening(true);
    try {
      const res = await fetch(`/api/exams/${examMeta.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "重新开放失败");
      }
      toast({ type: "success", title: `已继续开放「${examMeta.name}」` });
      await refreshStats();
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "重新开放失败" });
    } finally {
      setReopening(false);
    }
  }

  const rankedStudents = useMemo<StudentTableRow[]>(() => {
    const submittedOrder = new Map<number, number>();
    stats.students
      .filter((s) => s.submitted)
      .forEach((s, idx) => submittedOrder.set(s.studentId, idx + 1));

    return stats.students.map((s) => {
      const rank = submittedOrder.get(s.studentId);
      return {
        ...s,
        rankSort: rank ?? 999999,
        rankLabel: rank !== undefined ? String(rank) : "未交",
        scoreSort: s.submitted ? (s.score ?? 0) : -1,
        submittedLabel: s.submittedAt ? formatExamDateTime(s.submittedAt) : "暂无",
      };
    });
  }, [stats.students]);

  const exportRows = useMemo(
    () => sortStudentTableRows(rankedStudents, studentSort),
    [rankedStudents, studentSort],
  );

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    const list = rankedStudents.filter((s) => {
      if (studentFilter === "submitted" && !s.submitted) return false;
      if (studentFilter === "unsubmitted" && s.submitted) return false;
      if (studentFilter === "failed") {
        if (!s.submitted) return false;
        const pct = stats.maxScore > 0 ? (s.score ?? 0) / stats.maxScore : 0;
        if (pct >= 0.6) return false;
      }
      if (q) {
        return `${s.name} ${s.studentNo}`.toLowerCase().includes(q);
      }
      return true;
    });

    return sortStudentTableRows(list, studentSort);
  }, [rankedStudents, stats.maxScore, studentFilter, studentQuery, studentSort]);

  const studentTotalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safeStudentPage = Math.min(studentPage, studentTotalPages);
  const pageStudents = filteredStudents.slice(
    (safeStudentPage - 1) * PAGE_SIZE,
    safeStudentPage * PAGE_SIZE,
  );

  const sortedQuestions = useMemo(() => {
    if (questionSort === "accuracy") {
      return [...stats.questionStats].sort((a, b) => a.accuracy - b.accuracy || a.order - b.order);
    }
    return [...stats.questionStats].sort((a, b) => a.order - b.order);
  }, [stats.questionStats, questionSort]);

  const studentColumns: DataColumn<StudentTableRow>[] = [
    {
      key: "rankSort",
      label: "排名",
      sortable: true,
      numeric: false,
      width: isDesktop ? 72 : "15%",
      render: (_val, row) => <span className={styles.tabularCell}>{row.rankLabel}</span>,
    },
    {
      key: "studentNo",
      label: "学号",
      sortable: true,
      width: isDesktop ? undefined : "15%",
      render: (val) => {
        const fullNo = String(val);
        return (
          <span className={styles.tabularCell} title={fullNo}>
            {isDesktop ? fullNo : fullNo.slice(-2)}
          </span>
        );
      },
    },
    {
      key: "name",
      label: "姓名",
      sortable: true,
      width: isDesktop ? undefined : "23%",
    },
    {
      key: "scoreSort",
      label: "得分",
      sortable: true,
      numeric: true,
      width: isDesktop ? undefined : "25%",
      render: (_val, row) => {
        if (!row.submitted) {
          return row.inProgress ? (
            <span className={styles.inProgressCell}>作答中</span>
          ) : (
            <span className={styles.mutedCell}>未开始</span>
          );
        }
        const score = row.score ?? 0;
        const ratio = stats.maxScore > 0 ? score / stats.maxScore : 0;
        const tone = ratio < 0.6 ? "danger" : ratio < 0.8 ? "warning" : "success";
        return (
          <span className={styles.scoreValue} data-score-tone={tone}>
            {fmtScore(score)} / {fmtScore(stats.maxScore)}
          </span>
        );
      },
    },
    {
      key: "attemptCount",
      label: "作答次数",
      sortable: true,
      numeric: true,
      width: isDesktop ? 96 : "22%",
      render: (val) => <span className={styles.tabularCell}>{String(val)}</span>,
    },
    ...(isDesktop
      ? ([
          {
            key: "submittedLabel",
            label: "提交时间",
            sortable: true,
            render: (val) => <span className={styles.tabularCell}>{String(val)}</span>,
          },
          {
            key: "action",
            label: "答卷",
            sortable: false,
            width: 100,
            render: (_val, row) =>
              row.submitted ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDrillStudent(row);
                  }}
                >
                  查看答卷
                </Button>
              ) : row.inProgress ? (
                <span className={styles.inProgressCell}>作答中</span>
              ) : (
                <span className={styles.mutedCell}>未开始</span>
              ),
          },
        ] satisfies DataColumn<StudentTableRow>[])
      : []),
  ];

  const exportScopeLabel = selectedClassId
    ? (stats.classes.find((c) => String(c.id) === selectedClassId)?.name ?? "指定班级")
    : stats.classes.length === 1
      ? stats.classes[0]!.name
      : "全部参与班级汇总";

  const activeScopeName = selectedClassId
    ? `${stats.classes.find((c) => String(c.id) === selectedClassId)?.name ?? ""} 统计`
    : "全班汇总统计";

  const classOptions = useMemo(
    () => [
      { value: "", label: "全部参与班级（汇总）" },
      ...stats.classes.map((c) => ({ value: String(c.id), label: c.name })),
    ],
    [stats.classes],
  );

  const mobileRailItems: FloatingButtonGroupItem[] = [
    {
      id: "nav",
      label: mobileNavOpen ? "关闭功能切换" : "切换功能区",
      icon: (
        <IconMorph
          name="menu"
          state={mobileNavOpen}
          size={20}
          strokeWidth={1.75}
          aria-hidden={true}
        />
      ),
      pressed: mobileNavOpen,
      onSelect: () => {
        wakeRail();
        setMobileClassSheetOpen(false);
        setMobileNavOpen((prev) => !prev);
      },
    },
    ...(stats.classes.length > 1
      ? [
          {
            id: "class",
            label: "切换统计班级",
            icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
            pressed: Boolean(selectedClassId),
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setMobileClassSheetOpen(true);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : []),
    {
      id: "refresh",
      label: "刷新统计",
      icon: <RefreshCw size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileClassSheetOpen(false);
        void refreshStats();
      },
    },
    ...(examStatus === "active"
      ? [
          {
            id: "close",
            label: "结束收卷",
            icon: <Square size={18} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setMobileClassSheetOpen(false);
              openCloseDialog(false);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : examStatus === "closed"
        ? [
            {
              id: "reopen",
              label: "继续开放",
              icon: <Play size={18} strokeWidth={1.75} aria-hidden={true} />,
              onSelect: () => {
                wakeRail();
                setMobileNavOpen(false);
                setMobileClassSheetOpen(false);
                void handleReopenClick();
              },
            } satisfies FloatingButtonGroupItem,
          ]
        : []),
    {
      id: "export",
      label: "导出成绩单",
      icon: <Download size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileClassSheetOpen(false);
        setExportDialogOpen(true);
      },
    },
    ...(paperHref
      ? [
          {
            id: "detail",
            label: "查看试卷详情",
            icon: <FileText size={20} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              wakeRail();
              router.push(paperHref);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : []),
  ];

  const mainContent = (
    <div className={styles.mainStack} data-loading={loadingClass ? "true" : undefined}>
      <section className={styles.kpiGrid} aria-label="核心成绩指标">
        <MetricCard
          label="平均分"
          value={Number(stats.avgScore.toFixed(1))}
          suffix=" 分"
          context={`满分 ${fmtScore(stats.maxScore)} 分`}
        />
        <MetricCard
          label="提交人数"
          value={stats.submittedCount}
          suffix=" 人"
          context={`共 ${stats.totalStudents} 人${stats.inProgressCount > 0 ? ` · 作答中 ${stats.inProgressCount} 人` : ""}`}
        />
        <MetricCard
          label="及格率"
          value={Math.round(stats.passRate * 100)}
          suffix="%"
          context="≥ 60% 满分"
        />
        <MetricCard
          label="最高分"
          value={Number(stats.highScore.toFixed(1))}
          suffix=" 分"
          context={
            stats.submittedCount > 0 ? `最低 ${fmtScore(stats.lowScore)} 分` : "暂无作答"
          }
        />
      </section>

      {stats.submittedCount === 0 ? (
        <EmptyState
          icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="当前班级范围暂无提交作答"
          description={
            stats.inProgressCount > 0
              ? `当前有 ${stats.inProgressCount} 名学生正在作答，统计图表与学生成绩将在首份作答提交后生成。`
              : "统计图表与学生成绩将在首份作答提交后生成。"
          }
          action={
            paperHref ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => router.push(paperHref)}
              >
                查看试卷详情
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ScoreDistributionBoard stats={stats} onSelectStudent={setDrillStudent} />

          <Tabs defaultValue="students">
            <TabsList aria-label="统计维度">
              <TabsTrigger value="students">
                学生成绩（{stats.submittedCount}/{stats.totalStudents}）
              </TabsTrigger>
              <TabsTrigger value="questions">
                错题分析（{stats.questionStats.length} 题）
              </TabsTrigger>
            </TabsList>

            <TabsContent value="students">
              <div className={styles.tabPanelStack}>
                <div className={styles.tabToolbar}>
                  <div className={styles.segmentedWrap}>
                    <SegmentedControl
                      label="学生状态筛选"
                      className={styles.filterSegmented}
                      value={studentFilter}
                      onValueChange={(next) => {
                        setStudentFilter(
                          next as "all" | "submitted" | "unsubmitted" | "failed",
                        );
                        setStudentPage(1);
                      }}
                      options={[
                        { value: "all", label: "全部" },
                        { value: "submitted", label: "已交卷" },
                        { value: "unsubmitted", label: "未交卷" },
                        { value: "failed", label: "未及格" },
                      ]}
                    />
                  </div>

                  <div className={`${styles.searchWrap} arcSrLabelField`}>
                    <SearchField
                      label="搜索学生"
                      placeholder="搜姓名或学号..."
                      value={studentQuery}
                      onValueChange={(next) => {
                        setStudentQuery(next);
                        setStudentPage(1);
                      }}
                    />
                  </div>
                </div>

                {filteredStudents.length === 0 ? (
                  <EmptyState
                    icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
                    title="没有匹配的学生记录"
                    description="尝试切换状态筛选或清空搜索词。"
                    action={
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStudentFilter("all");
                          setStudentQuery("");
                          setStudentPage(1);
                        }}
                      >
                        重置条件
                      </Button>
                    }
                  />
                ) : (
                  <>
                    <SortableDataTable
                      rows={pageStudents}
                      columns={studentColumns}
                      rowKey={(row) => String(row.studentId)}
                      caption={`${examMeta.name} 学生成绩`}
                      align="left"
                      mobileLayout="table"
                      defaultSort={{ key: "rankSort", direction: "asc" }}
                      sort={studentSort}
                      onSortChange={(nextSort) => {
                        setStudentSort(nextSort);
                        setStudentPage(1);
                      }}
                      isRowClickable={(row) => row.submitted}
                      onRowClick={(row) => {
                        if (row.submitted) setDrillStudent(row);
                      }}
                    />

                    {studentTotalPages > 1 && (
                      <div className={styles.paginationRow}>
                        <span className={styles.paginationSummary}>
                          第 {safeStudentPage} / {studentTotalPages} 页 · 共{" "}
                          {filteredStudents.length} 人
                        </span>
                        <Pagination
                          page={safeStudentPage}
                          pageCount={studentTotalPages}
                          onPageChange={setStudentPage}
                          label="学生成绩分页"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </TabsContent>

            <TabsContent value="questions">
              <div className={styles.tabPanelStack}>
                {sortedQuestions.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 size={20} strokeWidth={1.75} aria-hidden={true} />}
                    title="当前范围暂无错题"
                    description="已提交作答中所有题目均已答对。"
                  />
                ) : (
                  <>
                    <div className={styles.tabToolbar}>
                      <SegmentedControl
                        label="错题排序"
                        className={styles.filterSegmented}
                        value={questionSort}
                        onValueChange={(next) => setQuestionSort(next as "order" | "accuracy")}
                        options={[
                          { value: "accuracy", label: "错误率优先" },
                          { value: "order", label: "按题号" },
                        ]}
                      />
                    </div>

                    <div className={styles.questionListCard}>
                      {sortedQuestions.map((q) => (
                        <QuestionAnalysisRow key={q.examQuestionId} q={q} />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="exams"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
      mobileBackHref={teacherRoutes.exams()}
      mobileBackLabel="返回考试管理"
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.breadcrumbRow}>
            <Breadcrumb
              ariaLabel="考试统计导航"
              items={[
                { label: "考试管理", href: teacherRoutes.exams() },
                { label: exam.name, ...(paperHref ? { href: paperHref } : {}) },
                { label: "成绩统计" },
              ]}
            />
            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>
          </div>

          <div className={styles.headerMain}>
            <div className={styles.titleBlock}>
              <h1 className={styles.pageTitle}>{examMeta.name}</h1>
              <div className={styles.metaLine}>
                <span className={styles.statusBadge} data-status={examStatus}>
                  <span className={styles.statusDot} data-status={examStatus} aria-hidden="true" />
                  <span>{STATUS_LABEL[examStatus]}</span>
                </span>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span>{examMeta.type === "EXAM" ? "考试" : "练习"}</span>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span>{activeScopeName}</span>
                {examMeta.deadline && (
                  <>
                    <span className={styles.metaDot} aria-hidden="true">
                      ·
                    </span>
                    <span className={deadlineExpired ? styles.metaExpired : styles.metaDate}>
                      截止 {formatExamDateTime(examMeta.deadline)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className={styles.desktopActions}>
              {stats.classes.length > 1 && (
                <div className={`${styles.classSelectWrap} arcSrLabelField`}>
                  <Select
                    label="按班级切换统计"
                    value={selectedClassId}
                    disabled={loadingClass}
                    onValueChange={(next) => void switchClass(next)}
                    options={classOptions}
                  />
                </div>
              )}

              <ButtonGroup
                size="sm"
                label="考试控制与工具"
                items={[
                  {
                    id: "refresh",
                    label: "刷新",
                    icon: <RefreshCw size={15} strokeWidth={1.75} aria-hidden={true} />,
                    disabled: loadingClass,
                    onSelect: () => void refreshStats(),
                  },
                  ...(examStatus === "active"
                    ? [
                        {
                          id: "close",
                          label: "结束收卷",
                          icon: <Square size={15} strokeWidth={1.75} aria-hidden={true} />,
                          onSelect: () => openCloseDialog(false),
                        },
                      ]
                    : examStatus === "closed"
                      ? [
                          {
                            id: "reopen",
                            label: "继续开放",
                            icon: <Play size={15} strokeWidth={1.75} aria-hidden={true} />,
                            disabled: reopening,
                            onSelect: () => void handleReopenClick(),
                          },
                          ...(stats.totalInProgressCount > 0
                            ? [
                                {
                                  id: "collect",
                                  label: `收缴草稿 (${stats.totalInProgressCount})`,
                                  icon: (
                                    <CheckCheck size={15} strokeWidth={1.75} aria-hidden={true} />
                                  ),
                                  onSelect: () => openCloseDialog(true),
                                },
                              ]
                            : []),
                        ]
                      : []),
                ]}
                menu={
                  !examMeta.isArchived || paperHref
                    ? {
                        label: "更多操作",
                        items: [
                          ...(!examMeta.isArchived
                            ? [
                                {
                                  id: "deadline",
                                  label: "修改截止时间",
                                  icon: (
                                    <CalendarClock
                                      size={16}
                                      strokeWidth={1.75}
                                      aria-hidden={true}
                                    />
                                  ),
                                  onSelect: () =>
                                    setEditDeadlineTarget({
                                      id: examMeta.id,
                                      name: examMeta.name,
                                      deadline: examMeta.deadline,
                                    }),
                                },
                              ]
                            : []),
                          ...(paperHref
                            ? [
                                {
                                  id: "detail",
                                  label: "查看试卷详情",
                                  icon: (
                                    <FileText size={16} strokeWidth={1.75} aria-hidden={true} />
                                  ),
                                  href: paperHref,
                                },
                              ]
                            : []),
                        ],
                      }
                    : undefined
                }
              />

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setExportDialogOpen(true)}
              >
                <Download size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>导出成绩单</span>
              </Button>
            </div>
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
            label="考试统计滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainContent}
          </ScrollArea>
        )}
      </div>

      <div
        className={styles.floatingRail}
        onPointerEnter={() => setRailHovering(true)}
        onPointerLeave={() => setRailHovering(false)}
        onFocus={() => setRailActivityTick((t) => t + 1)}
      >
        <AnimatePresence>
          {!isDesktop && showBackToTop && !mobileNavOpen && (
            <m.button
              key="back-to-top"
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
              key="rail-collapsed"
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
              key="rail-expanded"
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
                label="统计快捷操作栏"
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

      {/* 移动端切换统计班级 BottomSheet */}
      <BottomSheet
        open={mobileClassSheetOpen}
        onOpenChange={setMobileClassSheetOpen}
        title="切换统计班级"
        detents={[0.45, 0.72]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStack}>
          <Select
            label="统计班级范围"
            value={selectedClassId}
            disabled={loadingClass}
            onValueChange={(next) => {
              setMobileClassSheetOpen(false);
              void switchClass(next);
            }}
            options={classOptions}
          />
        </div>
      </BottomSheet>

      {/* 成绩单导出预览弹窗 */}
      {exportDialogMounted && (
        <ExportPreviewDialog
          open={exportDialogOpen}
          onOpenChange={setExportDialogOpen}
          exam={examMeta}
          stats={stats}
          selectedClassId={selectedClassId}
          scopeLabel={exportScopeLabel}
          rows={exportRows}
          sortState={studentSort}
        />
      )}

      {/* 结束收卷 / 收缴草稿 / 继续开放 / 修改截止时间弹窗 */}
      <CloseExamDialog
        target={closeTarget}
        onOpenChange={(open) => {
          if (!open) setCloseTarget(null);
        }}
        onDone={(result) => {
          toast({ type: "success", title: formatCloseExamToast(result) });
          void refreshStats();
        }}
      />

      <ReopenExamDialog
        target={reopenTarget}
        onOpenChange={(open) => {
          if (!open) setReopenTarget(null);
        }}
        onDone={(result) => {
          toast({ type: "success", title: `已继续开放「${result.examName}」` });
          void refreshStats();
        }}
      />

      <EditDeadlineDialog
        target={editDeadlineTarget}
        onOpenChange={(open) => {
          if (!open) setEditDeadlineTarget(null);
        }}
        onDone={(result) => {
          toast({
            type: "success",
            title: result.deadline
              ? `已更新「${result.examName}」截止时间`
              : `已将「${result.examName}」设为不限截止`,
          });
          void refreshStats();
        }}
      />

      {/* 学生答卷下钻面板 */}
      {attemptPanelMounted && (
        <StudentAttemptPanel
          examId={exam.id}
          maxScore={stats.maxScore}
          student={drillStudent}
          isDesktop={isDesktop}
          onClose={() => setDrillStudent(null)}
        />
      )}
    </TeacherShell>
  );
}
