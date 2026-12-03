"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUp,
  ChevronRight,
  Download,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Alert } from "@/components/arc/alert/alert";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { DatePicker } from "@/components/arc/date-picker/date-picker";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  ExpandingSearch,
  type ExpandingSearchItem,
} from "@/components/arc/expanding-search/expanding-search";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { Pagination } from "@/components/arc/pagination/pagination";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import {
  SortableDataTable,
  type DataColumn,
  type SortState,
} from "@/components/arc/sortable-data-table/sortable-data-table";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { ArcDemoShell, MobileUserMenuButton } from "@/components/ui-demo/banks/arc-demo-shell";
import { demoRoutes } from "@/components/ui-demo/routes";
import { useMediaMatch } from "@/components/ui-demo/use-media-match";
import type {
  ClassMonitorHeatmap,
  ClassMonitorOverview,
  MonitorParticipationType,
  MonitorRangePreset,
  MonitorStudentRow,
} from "@/lib/teacher-monitor";
import {
  formatClockFromMs,
  formatDateTime,
  formatDuration,
  formatLocalDateStr,
  parseLocalDate,
} from "./formatters";
import { MonitorAnalyticsSection } from "./monitor-analytics-section";
import { MonitorExportDialog } from "./monitor-export-dialog";
import { StudentMonitorPanel } from "./student-monitor-panel";
import styles from "./monitor-demo-workspace.module.css";

export type MonitorClassOption = {
  id: number;
  name: string;
  studentCount: number;
};

type StudentStatusFilter = "all" | "active" | "inactive";
type StudentTableRow = MonitorStudentRow & {
  actionsTotal: number;
  lastActiveMs: number;
};

const PAGE_SIZE = 20;
const RAIL_IDLE_MS = 5000;

const PARTICIPATION_LABEL: Record<MonitorParticipationType, string> = {
  both: "双线学习",
  exam_only: "仅练习/考试",
  practice_only: "仅自主刷题",
  inactive: "未学习",
};

const RANGE_PRESETS: Array<{ value: Exclude<MonitorRangePreset, "date">; label: string }> = [
  { value: "today", label: "今天" },
  { value: "yesterday", label: "昨天" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
];

function sortStudents(rows: StudentTableRow[], sort: SortState): StudentTableRow[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (sort.key === "studentNo") {
      return a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }) * dir;
    }
    if (sort.key === "name") {
      return (
        a.name.localeCompare(b.name, "zh-CN") * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    if (sort.key === "participationType") {
      return (
        a.participationType.localeCompare(b.participationType) * dir ||
        b.totalStudySec - a.totalStudySec
      );
    }
    if (sort.key === "totalStudySec") {
      return (
        (a.totalStudySec - b.totalStudySec) * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    if (sort.key === "actionsTotal") {
      return (
        (a.actionsTotal - b.actionsTotal) * dir ||
        (a.totalStudySec - b.totalStudySec) * dir
      );
    }
    if (sort.key === "practiceCount") {
      return (
        (a.practiceCount - b.practiceCount) * dir ||
        (a.totalStudySec - b.totalStudySec) * dir
      );
    }
    if (sort.key === "lastActiveMs") {
      return (
        (a.lastActiveMs - b.lastActiveMs) * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    return b.totalStudySec - a.totalStudySec;
  });
}

export function MonitorDemoWorkspace({
  userName,
  userUsername,
  isAdmin,
  classes,
  initialClassId,
  initialSubjectKey,
  initialRange,
  initialDate,
  todayDate,
  serverNowMs,
  initialOverview,
  initialHeatmap,
}: {
  userName: string;
  userUsername: string;
  isAdmin: boolean;
  classes: MonitorClassOption[];
  initialClassId: number | null;
  initialSubjectKey: string;
  initialRange: MonitorRangePreset;
  initialDate: string;
  todayDate: string;
  serverNowMs: number;
  initialOverview: ClassMonitorOverview | null;
  initialHeatmap: ClassMonitorHeatmap | null;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [classId, setClassId] = useState<number>(initialClassId ?? 0);
  const [subjectKey, setSubjectKey] = useState<string>(initialSubjectKey);
  const [range, setRange] = useState<MonitorRangePreset>(initialRange);
  const [date, setDate] = useState<string>(initialDate);

  const [overview, setOverview] = useState<ClassMonitorOverview | null>(initialOverview);
  const [overviewLoading, setOverviewLoading] = useState<boolean>(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [heatmap, setHeatmap] = useState<ClassMonitorHeatmap | null>(initialHeatmap);
  const [heatmapLoading, setHeatmapLoading] = useState<boolean>(false);
  const [heatmapError, setHeatmapError] = useState<string | null>(null);

  const [lastUpdatedMs, setLastUpdatedMs] = useState<number>(serverNowMs);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const [statusFilter, setStatusFilter] = useState<StudentStatusFilter>("all");
  const [activeParticipation, setActiveParticipation] = useState<MonitorParticipationType | null>(
    null,
  );
  const [query, setQuery] = useState<string>("");
  const [sortState, setSortState] = useState<SortState>({
    key: "totalStudySec",
    direction: "desc",
  });
  const [page, setPage] = useState<number>(1);

  const [selectedStudent, setSelectedStudent] = useState<MonitorStudentRow | null>(null);
  const [exportDialogOpen, setExportDialogOpen] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState<boolean>(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState<boolean>(false);

  const [railCollapsed, setRailCollapsed] = useState<boolean>(false);
  const [railHovering, setRailHovering] = useState<boolean>(false);
  const [railActivityTick, setRailActivityTick] = useState<number>(0);
  const [showBackToTop, setShowBackToTop] = useState<boolean>(false);

  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileSearchHostRef = useRef<HTMLDivElement>(null);
  const searchExpandedStartedRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const overviewRequestKeyRef = useRef<string>(
    initialClassId !== null
      ? `${initialClassId}:${initialSubjectKey}:${initialRange}:${initialDate}`
      : "",
  );
  const heatmapRequestKeyRef = useRef<string>(
    initialClassId !== null ? `${initialClassId}:${initialSubjectKey}` : "",
  );

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileFilterOpen ||
    mobileSearchOpen ||
    exportDialogOpen ||
    selectedStudent !== null;

  const wakeRail = useCallback(() => {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, railActivityTick]);

  // 移动端浮现 ExpandingSearch 时自动展开并聚焦
  useEffect(() => {
    if (!mobileSearchOpen) {
      searchExpandedStartedRef.current = false;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      const trigger = mobileSearchHostRef.current?.querySelector<HTMLButtonElement>(
        "button[aria-label]",
      );
      if (trigger && !trigger.hidden) {
        trigger.click();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileSearchOpen]);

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

  // 筛选状态同步到 URL（刷新不丢、可从班级详情带 classId 跳转）
  useEffect(() => {
    if (!classId) return;
    const sp = new URLSearchParams();
    sp.set("classId", String(classId));
    if (subjectKey !== "all") sp.set("subject", subjectKey);
    if (range !== "today") sp.set("range", range);
    if (range === "date" && date) sp.set("date", date);
    const nextUrl = `${window.location.pathname}?${sp.toString()}`;
    window.history.replaceState(null, "", nextUrl);
  }, [classId, subjectKey, range, date]);

  const fetchOverview = useCallback(
    async (
      targetClassId: number,
      targetSubject: string,
      targetRange: MonitorRangePreset,
      targetDate: string,
      signal?: AbortSignal,
    ) => {
      setOverviewLoading(true);
      setOverviewError(null);
      try {
        const sp = new URLSearchParams({
          classId: String(targetClassId),
          subject: targetSubject,
          range: targetRange,
          ...(targetRange === "date" ? { date: targetDate } : {}),
        });
        const res = await fetch(`/api/teacher/monitor?${sp.toString()}`, { signal });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载学情数据失败");
        }
        const data = json.data as ClassMonitorOverview;
        setOverview(data);
        if (data.selectedSubjectKey !== targetSubject) {
          setSubjectKey(data.selectedSubjectKey);
        }
        setLastUpdatedMs(Date.now());
      } catch (err) {
        if (signal?.aborted) return;
        const msg = err instanceof Error ? err.message : "加载学情数据失败";
        setOverviewError(msg);
      } finally {
        if (!signal?.aborted) {
          setOverviewLoading(false);
        }
      }
    },
    [],
  );

  const fetchHeatmap = useCallback(
    async (targetClassId: number, targetSubject: string, signal?: AbortSignal) => {
      setHeatmapLoading(true);
      setHeatmapError(null);
      try {
        const sp = new URLSearchParams({
          classId: String(targetClassId),
          subject: targetSubject,
          days: "180",
        });
        const res = await fetch(`/api/teacher/monitor/heatmap?${sp.toString()}`, { signal });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载学习热力图失败");
        }
        setHeatmap(json.data as ClassMonitorHeatmap);
      } catch (err) {
        if (signal?.aborted) return;
        setHeatmapError(err instanceof Error ? err.message : "加载学习热力图失败");
      } finally {
        if (!signal?.aborted) {
          setHeatmapLoading(false);
        }
      }
    },
    [],
  );

  // 总览数据随筛选变更加载
  useEffect(() => {
    if (!classId) return;
    const key = `${classId}:${subjectKey}:${range}:${date}`;
    if (overviewRequestKeyRef.current === key) {
      return;
    }
    overviewRequestKeyRef.current = key;
    const controller = new AbortController();
    void fetchOverview(classId, subjectKey, range, date, controller.signal);
    return () => controller.abort();
  }, [classId, subjectKey, range, date, fetchOverview]);

  // 热力图仅在切换班级或课程时加载
  useEffect(() => {
    if (!classId) return;
    const key = `${classId}:${subjectKey}`;
    if (heatmapRequestKeyRef.current === key) {
      return;
    }
    heatmapRequestKeyRef.current = key;
    const controller = new AbortController();
    void fetchHeatmap(classId, subjectKey, controller.signal);
    return () => controller.abort();
  }, [classId, subjectKey, fetchHeatmap]);

  async function handleManualRefresh() {
    if (!classId || refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([
        fetchOverview(classId, subjectKey, range, date),
        fetchHeatmap(classId, subjectKey),
      ]);
      toast({ type: "success", title: "学情数据已刷新" });
    } catch {
      toast({ type: "error", title: "刷新学情数据失败，请稍后重试" });
    } finally {
      setRefreshing(false);
    }
  }

  function handleSelectClass(nextClassIdStr: string) {
    const nextId = Number(nextClassIdStr);
    if (!Number.isInteger(nextId) || nextId <= 0 || nextId === classId) return;
    setClassId(nextId);
    setSubjectKey("all");
    setActiveParticipation(null);
    setSelectedStudent(null);
    setPage(1);
  }

  function handleSelectSubject(nextSubject: string) {
    setSubjectKey(nextSubject);
    setActiveParticipation(null);
    setPage(1);
  }

  function handleSelectHeatmapDate(clickedDate: string) {
    if (range === "date" && date === clickedDate) {
      setRange("today");
      setDate(todayDate);
      setPage(1);
      return;
    }
    setDate(clickedDate);
    setRange("date");
    setPage(1);
  }

  const classOptions = useMemo(
    () =>
      classes.map((c) => ({
        value: String(c.id),
        label: `${c.name}（${c.studentCount}人）`,
      })),
    [classes],
  );

  const subjectOptions = useMemo(
    () => [
      { value: "all", label: "全部课程" },
      ...(overview?.subjects ?? []).map((s) => ({
        value: s.key,
        label: s.name,
      })),
    ],
    [overview?.subjects],
  );

  const allSortedRows = useMemo<StudentTableRow[]>(() => {
    if (!overview) return [];
    const list = overview.students.map((s) => ({
      ...s,
      actionsTotal: s.examAttemptCount + s.practiceCount,
      lastActiveMs: s.lastActiveAt ? new Date(s.lastActiveAt).getTime() : 0,
    }));
    return sortStudents(list, sortState);
  }, [overview, sortState]);

  const tableRows = useMemo<StudentTableRow[]>(() => {
    const q = query.trim().toLowerCase();
    return allSortedRows.filter((s) => {
      if (activeParticipation && s.participationType !== activeParticipation) return false;
      if (!activeParticipation) {
        if (statusFilter === "active" && !s.active) return false;
        if (statusFilter === "inactive" && s.active) return false;
      }
      if (q && !`${s.name} ${s.studentNo}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allSortedRows, activeParticipation, statusFilter, query]);

  const hasActiveStudentFilter = Boolean(
    activeParticipation || statusFilter !== "all" || query.trim().length > 0,
  );

  const totalPages = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = tableRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const searchItems = useMemo<ExpandingSearchItem[]>(() => {
    if (!overview) return [];
    return overview.students.map((s) => ({
      id: String(s.studentId),
      title: s.name,
      meta: `${s.studentNo} · ${PARTICIPATION_LABEL[s.participationType]} · ${formatDuration(s.totalStudySec)}`,
      group: s.active ? "已参与学习" : "暂未学习",
      keywords: [s.studentNo, PARTICIPATION_LABEL[s.participationType]],
    }));
  }, [overview]);

  const searchSuggestions = useMemo(
    () => searchItems.slice(0, 5),
    [searchItems],
  );

  const studentColumns: DataColumn<StudentTableRow>[] = [
    {
      key: "studentNo",
      label: "学号",
      sortable: true,
      width: 112,
      render: (val) => <span className={styles.tabularCell}>{String(val)}</span>,
    },
    {
      key: "name",
      label: "姓名",
      sortable: true,
    },
    {
      key: "participationType",
      label: "参与分层",
      sortable: true,
      width: 132,
      render: (_val, row) => (
        <span className={styles.statusText} data-type={row.participationType}>
          <span className={styles.statusDot} aria-hidden="true" />
          <span>{PARTICIPATION_LABEL[row.participationType]}</span>
        </span>
      ),
    },
    {
      key: "totalStudySec",
      label: "学习时长",
      sortable: true,
      numeric: true,
      width: 120,
      render: (_val, row) => (
        <span className={styles.tabularCell}>{formatDuration(row.totalStudySec)}</span>
      ),
    },
    {
      key: "actionsTotal",
      label: "练习 / 考试",
      sortable: true,
      render: (_val, row) =>
        row.examAttemptCount > 0 ? (
          <span className={styles.tabularCell}>
            {row.examAttemptCount} 次
            {row.avgExamScorePct !== null ? ` · 均分 ${row.avgExamScorePct}%` : ""}
          </span>
        ) : (
          <span className={styles.mutedCell}>暂无</span>
        ),
    },
    {
      key: "practiceCount",
      label: "自主刷题",
      sortable: true,
      render: (_val, row) =>
        row.practiceCount > 0 ? (
          <span className={styles.tabularCell}>
            {row.practiceCount} 题
            {row.practiceAccuracy !== null ? ` · ${row.practiceAccuracy}%` : ""}
          </span>
        ) : (
          <span className={styles.mutedCell}>暂无</span>
        ),
    },
    {
      key: "lastActiveMs",
      label: "最近活跃",
      sortable: true,
      render: (_val, row) =>
        row.lastActiveAt ? (
          <span className={styles.tabularCell}>{formatDateTime(row.lastActiveAt)}</span>
        ) : (
          <span className={styles.mutedCell}>暂无</span>
        ),
    },
  ];

  const mobileRailItems: FloatingButtonGroupItem[] = [
    {
      id: "nav",
      label: mobileNavOpen ? "关闭功能导航" : "切换功能区",
      icon: <IconMorph name="menu" state={mobileNavOpen} size={20} strokeWidth={1.75} />,
      pressed: mobileNavOpen,
      onSelect: () => {
        setMobileFilterOpen(false);
        setMobileSearchOpen(false);
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "filter",
      label: "筛选班级与周期",
      icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileFilterOpen,
      onSelect: () => {
        setMobileNavOpen(false);
        setMobileSearchOpen(false);
        setMobileFilterOpen(true);
      },
    },
    {
      id: "search",
      label: "搜索学生",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileSearchOpen,
      onSelect: () => {
        setMobileNavOpen(false);
        setMobileFilterOpen(false);
        setMobileSearchOpen(true);
      },
    },
    {
      id: "export",
      label: "导出分析",
      icon: <Download size={20} strokeWidth={1.75} aria-hidden={true} />,
      disabled: !overview,
      onSelect: () => {
        setMobileNavOpen(false);
        setMobileFilterOpen(false);
        setMobileSearchOpen(false);
        setExportDialogOpen(true);
      },
    },
    {
      id: "refresh",
      label: "刷新数据",
      icon: <RefreshCw size={20} strokeWidth={1.75} aria-hidden={true} />,
      disabled: refreshing || !classId,
      onSelect: () => {
        void handleManualRefresh();
      },
    },
  ];

  const activeClassName =
    overview?.classInfo.name ?? classes.find((c) => c.id === classId)?.name ?? "未选班级";

  const mainContent =
    classes.length === 0 ? (
      <div className={styles.emptyWrap}>
        <EmptyState
          icon={<Activity size={24} strokeWidth={1.75} aria-hidden={true} />}
          title="暂无授课班级"
          description="请先在班级管理中创建班级或加入已有的授课班级，之后即可查看班级学情。"
          action={
            <Button
              type="button"
              variant="primary"
              onClick={() => router.push(demoRoutes.classes())}
            >
              前往班级管理
            </Button>
          }
        />
      </div>
    ) : overviewLoading && !overview ? (
      <div className={styles.mainStack} aria-label="正在加载学情监控数据">
        <div className={styles.loadingGrid}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={styles.loadingCard}>
              <Skeleton lines={3} label="正在加载指标卡" />
            </div>
          ))}
        </div>
        <div className={styles.loadingCard}>
          <Skeleton lines={5} label="正在加载分析图表" />
        </div>
        <div className={styles.loadingCard}>
          <Skeleton lines={6} label="正在加载学生明细表" />
        </div>
      </div>
    ) : overviewError && !overview ? (
      <Alert tone="danger" title="无法加载班级学情">
        <p>{overviewError}</p>
        <div className={styles.errorActions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void fetchOverview(classId, subjectKey, range, date)}
          >
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
            <span>重试加载</span>
          </Button>
        </div>
      </Alert>
    ) : overview ? (
      <div className={styles.mainStack} data-loading={overviewLoading ? "true" : undefined}>
        {overviewError && (
          <Alert
            tone="danger"
            title="更新学情数据失败"
            onDismiss={() => setOverviewError(null)}
          >
            <p>{overviewError}</p>
            <div className={styles.errorActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void fetchOverview(classId, subjectKey, range, date)}
              >
                <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>重试加载</span>
              </Button>
            </div>
          </Alert>
        )}

        <MonitorAnalyticsSection
          overview={overview}
          heatmap={heatmap}
          heatmapLoading={heatmapLoading}
          heatmapError={heatmapError}
          onRetryHeatmap={() => void fetchHeatmap(classId, subjectKey)}
          selectedDate={range === "date" ? date : null}
          onSelectHeatmapDate={handleSelectHeatmapDate}
          activeParticipation={activeParticipation}
          onParticipationChange={(next) => {
            setActiveParticipation(next);
            setPage(1);
          }}
          isDesktop={isDesktop}
        />

        <section className={styles.tableSection} aria-label="学生学习明细">
          <div className={styles.tableHeader}>
            <div className={styles.tableTitleBlock}>
              <h2 className={styles.tableTitle}>
                学生学习明细（{tableRows.length} / {overview.students.length}）
              </h2>
              <span className={styles.tableSub}>
                点击任意学生查看当前周期内的练习与自主刷题时间线
              </span>
            </div>

            <div className={styles.tableTools}>
              {activeParticipation ? (
                <button
                  type="button"
                  className={styles.participationChip}
                  onClick={() => {
                    setActiveParticipation(null);
                    setPage(1);
                  }}
                >
                  <span>已按「{PARTICIPATION_LABEL[activeParticipation]}」筛选</span>
                  <X size={14} strokeWidth={1.75} aria-hidden={true} />
                </button>
              ) : (
                <SegmentedControl
                  label="学习状态筛选"
                  value={statusFilter}
                  onValueChange={(next) => {
                    setStatusFilter(next as StudentStatusFilter);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: "全部" },
                    { value: "active", label: "已学习" },
                    { value: "inactive", label: "未学习" },
                  ]}
                />
              )}

              <div className={`${styles.searchWrap} arcSrLabelField`}>
                <SearchField
                  label="搜索学生"
                  placeholder="搜姓名或学号"
                  value={query}
                  onValueChange={(next) => {
                    setQuery(next);
                    setPage(1);
                  }}
                />
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                className={styles.exportBtn}
                onClick={() => setExportDialogOpen(true)}
              >
                <Download size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>导出分析</span>
              </Button>
            </div>
          </div>

          {isDesktop ? (
            <>
              <div className={styles.tableScrollWrap}>
                <SortableDataTable
                  rows={pageRows}
                  columns={studentColumns}
                  rowKey="studentId"
                  caption="学生学情明细表"
                  emptyMessage="暂无匹配的学生记录"
                  sort={sortState}
                  onSortChange={setSortState}
                  onRowClick={(row) => setSelectedStudent(row)}
                  align="left"
                />
              </div>

              {totalPages > 1 && (
                <div className={styles.paginationRow}>
                  <span className={styles.paginationMeta}>
                    第 {safePage} / {totalPages} 页 · 共 {tableRows.length} 人
                  </span>
                  <Pagination
                    page={safePage}
                    pageCount={totalPages}
                    onPageChange={setPage}
                    label="学生明细分页"
                  />
                </div>
              )}
            </>
          ) : pageRows.length === 0 ? (
            <EmptyState
              icon={<Search size={20} strokeWidth={1.75} aria-hidden={true} />}
              title="暂无匹配的学生"
              description="尝试清空姓名或学号搜索，或切回全部学生。"
              action={
                query || activeParticipation || statusFilter !== "all" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setActiveParticipation(null);
                      setStatusFilter("all");
                      setPage(1);
                    }}
                  >
                    重置名单筛选
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className={styles.mobileCardList}>
                {pageRows.map((s) => (
                  <button
                    key={s.studentId}
                    type="button"
                    className={styles.mobileStudentCard}
                    onClick={() => setSelectedStudent(s)}
                  >
                    <div className={styles.mobileStudentTop}>
                      <div className={styles.mobileStudentId}>
                        <span className={styles.mobileStudentName}>{s.name}</span>
                        <span className={styles.mobileStudentNo}>{s.studentNo}</span>
                      </div>
                      <span className={styles.statusText} data-type={s.participationType}>
                        <span className={styles.statusDot} aria-hidden="true" />
                        <span>{PARTICIPATION_LABEL[s.participationType]}</span>
                        <ChevronRight size={14} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                    </div>

                    <div className={styles.mobileStudentMetrics}>
                      <span className={styles.mobileStudentDuration}>
                        学习 {formatDuration(s.totalStudySec)}
                      </span>
                      <span>
                        考练 {s.examAttemptCount} 次 · 刷题 {s.practiceCount} 题
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              {totalPages > 1 && (
                <div className={styles.paginationRow}>
                  <span className={styles.paginationMeta}>
                    第 {safePage} / {totalPages} 页
                  </span>
                  <Pagination
                    page={safePage}
                    pageCount={totalPages}
                    onPageChange={setPage}
                    label="学生明细分页"
                  />
                </div>
              )}
            </>
          )}
        </section>
      </div>
    ) : null;

  return (
    <ArcDemoShell
      userName={userName}
      userUsername={userUsername}
      isAdmin={isAdmin}
      activeNav="monitor"
      legacyHref="/teacher/monitor"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.headerTopRow}>
            <div className={styles.titleGroup}>
              <h1 className={styles.pageTitle}>学情监控</h1>
              {overview && (
                <div className={styles.mobileSubMeta}>
                  <span>{activeClassName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{overview.rangeInfo.label}</span>
                </div>
              )}
            </div>

            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>

            {classes.length > 0 && (
              <div className={styles.desktopHeaderActions}>
                <span className={styles.updatedMeta}>
                  更新于 {formatClockFromMs(lastUpdatedMs)}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={refreshing}
                  onClick={() => void handleManualRefresh()}
                >
                  <RefreshCw size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>刷新数据</span>
                </Button>
              </div>
            )}
          </div>

          {classes.length > 0 && (
            <div className={styles.filterBar} aria-label="学情筛选栏">
              <div className={`${styles.selectField} arcSrLabelField`}>
                <Select
                  label="选择授课班级"
                  value={String(classId)}
                  options={classOptions}
                  onValueChange={handleSelectClass}
                />
              </div>

              <div className={`${styles.subjectSelectField} arcSrLabelField`}>
                <Select
                  label="选择课程"
                  value={subjectKey}
                  options={subjectOptions}
                  onValueChange={handleSelectSubject}
                />
              </div>

              <SegmentedControl
                label="统计周期"
                value={range === "date" ? "" : range}
                onValueChange={(next) => {
                  setRange(next as Exclude<MonitorRangePreset, "date">);
                  setPage(1);
                }}
                options={RANGE_PRESETS}
              />

              <div className={`${styles.datePickerField} arcSrLabelField`}>
                <DatePicker
                  label="按指定日期查看"
                  placeholder="指定日期"
                  locale="zh-CN"
                  format={{ month: "numeric", day: "numeric", year: "numeric" }}
                  value={range === "date" ? parseLocalDate(date) : undefined}
                  maxDate={parseLocalDate(todayDate)}
                  showToday
                  onChange={(nextDate) => {
                    if (!nextDate) {
                      setRange("today");
                      setDate(todayDate);
                      setPage(1);
                      return;
                    }
                    setDate(formatLocalDateStr(nextDate));
                    setRange("date");
                    setPage(1);
                  }}
                />
              </div>

              {overview && (
                <span className={styles.periodSummary}>
                  周期：{overview.rangeInfo.label}
                </span>
              )}
            </div>
          )}
        </header>

        {isDesktop ? (
          mainContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="学情监控内容区"
            onScroll={handleMobileScroll}
          >
            {mainContent}
          </ScrollArea>
        )}
      </div>

      {/* 移动端中上部居中 ExpandingSearch 覆盖层 */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            key="mobile-monitor-search"
            className={styles.mobileSearchBackdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{
              opacity: 0,
              transition: {
                duration: reduced ? motionTokens.duration.instant : motionTokens.duration.exit,
                ease: [...motionTokens.ease.exit],
              },
            }}
            transition={{
              duration: reduced ? motionTokens.duration.instant : motionTokens.duration.fast,
              ease: [...motionTokens.ease.enter],
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileSearchOpen(false);
            }}
          >
            <div ref={mobileSearchHostRef} className={styles.mobileSearchHost}>
              <ExpandingSearch
                label="搜索学生学习记录"
                placeholder="输入学生姓名或学号"
                anchor="center"
                expandedWidth={420}
                maxResults={6}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="班级学生"
                emptyHint="输入学生姓名或学号快速查看个人时间线。"
                onExpandedChange={(open) => {
                  if (open) {
                    searchExpandedStartedRef.current = true;
                  } else if (searchExpandedStartedRef.current) {
                    searchExpandedStartedRef.current = false;
                    setMobileSearchOpen(false);
                  }
                }}
                onSelect={(item) => {
                  const found = overview?.students.find((s) => String(s.studentId) === item.id);
                  setMobileSearchOpen(false);
                  if (found) {
                    setSelectedStudent(found);
                  }
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 移动端右下角拇指热区悬浮控制区 */}
      <div
        className={styles.floatingRail}
        onPointerEnter={() => setRailHovering(true)}
        onPointerLeave={() => setRailHovering(false)}
        onFocus={() => setRailActivityTick((t) => t + 1)}
      >
        <AnimatePresence>
          {!isDesktop && showBackToTop && !mobileNavOpen && !mobileSearchOpen && (
            <motion.button
              key="monitor-back-to-top"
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
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence mode="popLayout" initial={false}>
          {railCollapsed && !mobileNavOpen ? (
            <motion.button
              key="monitor-rail-collapsed"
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
            </motion.button>
          ) : (
            <motion.div
              key="monitor-rail-expanded"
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
                label="学情监控快捷操作栏"
                variant="floating"
                size="md"
                orientation="vertical"
                iconOnly
                tooltipSide="left"
                className={styles.mobileFloatingTray}
                items={mobileRailItems}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 移动端筛选 BottomSheet */}
      <BottomSheet
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
        title="筛选班级与周期"
        detents={[0.62, 0.88]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStack}>
          {classes.length > 0 && (
            <>
              <Select
                label="授课班级"
                value={String(classId)}
                options={classOptions}
                onValueChange={(next) => {
                  handleSelectClass(next);
                }}
              />

              <Select
                label="课程范围"
                value={subjectKey}
                options={subjectOptions}
                onValueChange={(next) => {
                  handleSelectSubject(next);
                }}
              />

              <div className={styles.sheetField}>
                <span className={styles.sheetLabel}>统计周期</span>
                <SegmentedControl
                  label="统计周期"
                  fullWidth
                  value={range === "date" ? "" : range}
                  onValueChange={(next) => {
                    setRange(next as Exclude<MonitorRangePreset, "date">);
                    setPage(1);
                  }}
                  options={RANGE_PRESETS}
                />
              </div>

              <DatePicker
                label="指定日期"
                placeholder="选择单日查看"
                locale="zh-CN"
                format={{ month: "numeric", day: "numeric", year: "numeric" }}
                value={range === "date" ? parseLocalDate(date) : undefined}
                maxDate={parseLocalDate(todayDate)}
                showToday
                onChange={(nextDate) => {
                  if (!nextDate) {
                    setRange("today");
                    setDate(todayDate);
                    setPage(1);
                    return;
                  }
                  setDate(formatLocalDateStr(nextDate));
                  setRange("date");
                  setPage(1);
                  setMobileFilterOpen(false);
                }}
              />
            </>
          )}
        </div>
      </BottomSheet>

      {/* 学生个人时间线与答卷下钻面板 */}
      {classId > 0 && (
        <StudentMonitorPanel
          student={selectedStudent}
          classId={classId}
          subjectKey={subjectKey}
          range={range}
          date={date}
          serverNowMs={serverNowMs}
          isDesktop={isDesktop}
          onClose={() => setSelectedStudent(null)}
        />
      )}

      {/* 学情分析导出预览弹窗 */}
      {overview && (
        <MonitorExportDialog
          open={exportDialogOpen}
          onOpenChange={setExportDialogOpen}
          overview={overview}
          subjectKey={subjectKey}
          range={range}
          date={date}
          filteredRows={tableRows}
          allRows={allSortedRows}
          hasActiveFilter={hasActiveStudentFilter}
          statusFilter={statusFilter}
          activeParticipation={activeParticipation}
          query={query}
          sortState={sortState}
        />
      )}
    </ArcDemoShell>
  );
}
