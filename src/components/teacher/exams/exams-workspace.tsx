"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  BarChart3,
  CalendarClock,
  CheckCheck,
  Copy,
  FileText,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, useReducedMotion } from "motion/react";
import { m } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogClose, DialogContent } from "@/components/arc/dialog/dialog";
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
import { Input } from "@/components/arc/input/input";
import { Pagination } from "@/components/arc/pagination/pagination";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import type { SubjectOption } from "@/components/teacher/banks/types";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { buildDisplaySubjects } from "@/lib/subject-display";
import {
  CloseExamDialog,
  EditDeadlineDialog,
  ReopenExamDialog,
  formatCloseExamToast,
  type CloseExamTarget,
  type EditDeadlineTarget,
  type ReopenExamTarget,
} from "./exam-lifecycle-dialogs";
import {
  computeExamStatus,
  formatExamDateTime,
  isExamDeadlineExpired,
  toDatetimeLocalValue,
  type ExamClassOption,
  type ExamLifecycleStatus,
  type ExamSummary,
} from "./types";
import styles from "./exams-workspace.module.css";

type StatusFilter = "all_active" | "active" | "closed" | "archived";
type TypeFilter = "ALL" | "EXAM" | "PRACTICE";
type SortBy = "created" | "deadline" | "attempts";

const PAGE_SIZE = 10;
const RAIL_IDLE_MS = 5000;

const STATUS_LABEL: Record<ExamLifecycleStatus, string> = {
  active: "进行中",
  closed: "已结束",
  archived: "已下架",
};

export function ExamsWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  initialExams,
  classes,
  subjects,
  serverNowIso,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  initialExams: ExamSummary[];
  classes: ExamClassOption[];
  subjects: SubjectOption[];
  serverNowIso: string;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [exams, setExams] = useState<ExamSummary[]>(initialExams);
  const [nowIso, setNowIso] = useState(serverNowIso);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all_active");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("created");
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<ExamSummary | null>(null);
  const [closeTarget, setCloseTarget] = useState<CloseExamTarget | null>(null);
  const [reopenTarget, setReopenTarget] = useState<ReopenExamTarget | null>(null);
  const [editDeadlineTarget, setEditDeadlineTarget] = useState<EditDeadlineTarget | null>(null);
  const [reopeningId, setReopeningId] = useState<number | null>(null);
  const [copyTarget, setCopyTarget] = useState<ExamSummary | null>(null);
  const [copyName, setCopyName] = useState("");
  const [copyClassIds, setCopyClassIds] = useState<number[]>([]);
  const [copyDeadline, setCopyDeadline] = useState("");
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileSearchHostRef = useRef<HTMLDivElement>(null);
  const searchExpandedStartedRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const nowMs = useMemo(() => new Date(nowIso).getTime(), [nowIso]);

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
    mobileFilterOpen ||
    mobileSearchOpen ||
    deleteTarget !== null ||
    closeTarget !== null ||
    reopenTarget !== null ||
    editDeadlineTarget !== null ||
    copyTarget !== null;

  function wakeRail() {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      const isEditing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !isEditing) {
        e.preventDefault();
        if (isDesktop) {
          desktopSearchRef.current?.focus();
        } else {
          setRailCollapsed(false);
          setMobileNavOpen(false);
          setMobileSearchOpen(true);
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDesktop]);

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, railActivityTick]);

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

  async function reloadExams() {
    try {
      const res = await fetch("/api/exams?includeArchived=1", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setExams(json.data as ExamSummary[]);
        setNowIso(new Date().toISOString());
      }
    } catch {
      router.refresh();
    }
  }

  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  function matchDimensions(
    e: ExamSummary,
    opts: {
      ignoreStatus?: boolean;
      ignoreType?: boolean;
      ignoreClass?: boolean;
      ignoreSubject?: boolean;
    } = {},
  ) {
    if (terms.length > 0) {
      const hay = `${e.name} ${e.subject ?? ""} ${e.classes.map((c) => c.name).join(" ")}`.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    const st = computeExamStatus(e, nowMs);
    if (!opts.ignoreStatus) {
      if (statusFilter === "all_active" && st === "archived") return false;
      if (statusFilter !== "all_active" && st !== statusFilter) return false;
    }
    if (!opts.ignoreType && typeFilter !== "ALL" && e.type !== typeFilter) return false;
    if (!opts.ignoreClass && classFilter !== "all") {
      if (!e.classes.some((c) => String(c.id) === classFilter)) return false;
    }
    if (!opts.ignoreSubject && subjectFilter !== "all") {
      if (subjectFilter === "none" && e.subjectId !== null) return false;
      if (subjectFilter !== "none" && String(e.subjectId ?? "") !== subjectFilter) return false;
    }
    return true;
  }

  const classCounts = useMemo(() => {
    const m = new Map<number, number>();
    let all = 0;
    for (const e of exams) {
      if (!matchDimensions(e, { ignoreClass: true })) continue;
      all += 1;
      for (const c of e.classes) {
        m.set(c.id, (m.get(c.id) ?? 0) + 1);
      }
    }
    return { m, all };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, terms, statusFilter, typeFilter, subjectFilter, nowMs]);

  const subjectCounts = useMemo(() => {
    const m = new Map<number, number>();
    let all = 0;
    let none = 0;
    for (const e of exams) {
      if (!matchDimensions(e, { ignoreSubject: true })) continue;
      all += 1;
      if (e.subjectId != null) m.set(e.subjectId, (m.get(e.subjectId) ?? 0) + 1);
      else none += 1;
    }
    return { m, all, none };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, terms, statusFilter, typeFilter, classFilter, nowMs]);

  const filtered = useMemo(() => {
    const list = exams.filter((e) => matchDimensions(e));
    return list.sort((a, b) => {
      if (sortBy === "attempts") return b.attemptCount - a.attemptCount;
      if (sortBy === "deadline") {
        if (!a.deadline && !b.deadline) return 0;
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, terms, statusFilter, typeFilter, classFilter, subjectFilter, sortBy, nowMs]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const searchItems = useMemo<ExpandingSearchItem[]>(() => {
    return exams
      .filter((e) => !e.deletedAt)
      .map((e) => ({
        id: String(e.id),
        title: e.name,
        group: e.type === "EXAM" ? "考试" : "练习",
        meta: `${e.questionCount} 题 · ${e.attemptCount} 次作答 · ${e.classes.map((c) => c.name).join("、") || "未关联班级"}`,
        icon: <BarChart3 size={16} strokeWidth={1.75} aria-hidden={true} />,
        keywords: [e.subject ?? "", ...e.classes.map((c) => c.name)],
      }));
  }, [exams]);

  const searchSuggestions = useMemo<ExpandingSearchItem[]>(() => {
    return exams
      .filter((e) => !e.deletedAt)
      .slice(0, 5)
      .map((e) => ({
        id: String(e.id),
        title: e.name,
        meta: `${e.attemptCount} 次作答 · ${e.subject ?? "未归类"}`,
        icon: <BarChart3 size={16} strokeWidth={1.75} aria-hidden={true} />,
      }));
  }, [exams]);

  function openCopyDialog(e: ExamSummary) {
    setCopyTarget(e);
    setCopyName(`${e.name}（副本）`);
    setCopyClassIds(e.classes.map((c) => c.id));
    setCopyDeadline(e.deadline ? toDatetimeLocalValue(e.deadline) : "");
    setCopyError(null);
  }

  async function submitCopy(ev: React.FormEvent) {
    ev.preventDefault();
    if (!copyTarget) return;
    if (!copyName.trim()) {
      setCopyError("请输入新考试名称");
      return;
    }
    if (copyClassIds.length === 0) {
      setCopyError("请至少选择一个参与班级");
      return;
    }
    setCopyBusy(true);
    setCopyError(null);
    try {
      const res = await fetch(`/api/exams/${copyTarget.id}/copy`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: copyName.trim(),
          classIds: copyClassIds,
          deadline: copyDeadline ? new Date(copyDeadline).toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "复制失败");
      }
      setCopyTarget(null);
      toast({ type: "success", title: `已复制发布「${json.data.name}」` });
      await reloadExams();
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : "复制失败");
    } finally {
      setCopyBusy(false);
    }
  }

  async function executeDeleteExam(target: ExamSummary) {
    const res = await fetch(`/api/exams/${target.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "操作失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({
      type: "success",
      title: json.data.softDeleted
        ? `已下架「${target.name}」（保留历史作答记录）`
        : `已彻底删除「${target.name}」`,
    });
    setDeleteTarget(null);
    await reloadExams();
  }

  async function restoreExam(target: ExamSummary) {
    try {
      const res = await fetch(`/api/exams/${target.id}/restore`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "恢复失败");
      }
      toast({ type: "success", title: `已恢复上架「${target.name}」` });
      await reloadExams();
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "恢复失败" });
    }
  }

  async function handleReopenClick(target: ExamSummary) {
    if (isExamDeadlineExpired(target.deadline, nowMs)) {
      setReopenTarget({ id: target.id, name: target.name, deadline: target.deadline });
      return;
    }
    setReopeningId(target.id);
    try {
      const res = await fetch(`/api/exams/${target.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "重新开放失败");
      }
      toast({ type: "success", title: `已继续开放「${target.name}」` });
      await reloadExams();
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "重新开放失败" });
    } finally {
      setReopeningId(null);
    }
  }

  const visibleSubjects = useMemo(() => {
    const active = subjects.filter((s) => {
      const count = subjectCounts.m.get(s.id) ?? 0;
      return count > 0 || subjectFilter === String(s.id);
    });
    return buildDisplaySubjects(active);
  }, [subjects, subjectCounts.m, subjectFilter]);

  const selectedSubject = useMemo(() => {
    const parsed = Number(subjectFilter);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    return (
      visibleSubjects.find((s) => s.id === parsed) ??
      subjects.find((s) => s.id === parsed) ??
      null
    );
  }, [subjectFilter, visibleSubjects, subjects]);

  const hasFacetIndicator =
    typeFilter !== "ALL" || classFilter !== "all" || subjectFilter !== "all";

  function resetFilters() {
    setStatusFilter("all_active");
    setTypeFilter("ALL");
    setClassFilter("all");
    setSubjectFilter("all");
    setQuery("");
    setPage(1);
  }

  function facetControls(groupPrefix: string, onPick?: () => void) {
    return (
      <>
        <div className={styles.facetSection}>
          <p className={styles.facetHeading}>状态</p>
          <SegmentedControl
            label="状态筛选"
            fullWidth
            className={styles.scopeSegmented}
            value={statusFilter}
            onValueChange={(next) => {
              setStatusFilter(next as StatusFilter);
              setPage(1);
              onPick?.();
            }}
            options={[
              { value: "all_active", label: "有效" },
              { value: "active", label: "进行中" },
              { value: "closed", label: "已结束" },
              { value: "archived", label: "已下架" },
            ]}
          />
        </div>

        <div className={styles.facetSection}>
          <p className={styles.facetHeading}>类型</p>
          <SegmentedControl
            label="类型筛选"
            fullWidth
            className={styles.scopeSegmented}
            value={typeFilter}
            onValueChange={(next) => {
              setTypeFilter(next as TypeFilter);
              setPage(1);
              onPick?.();
            }}
            options={[
              { value: "ALL", label: "全部" },
              { value: "EXAM", label: "考试" },
              { value: "PRACTICE", label: "练习" },
            ]}
          />
        </div>

        <div className={styles.facetSection}>
          <p className={styles.facetHeading}>参与班级</p>
          <LayoutGroup id={`${groupPrefix}-class-facets`}>
            <div className={styles.facetList}>
              <button
                type="button"
                className={styles.facetBtn}
                data-selected={classFilter === "all" ? "true" : undefined}
                onClick={() => {
                  setClassFilter("all");
                  setPage(1);
                  onPick?.();
                }}
              >
                {classFilter === "all" && (
                  <m.span
                    layoutId="exam-class-pill"
                    className={styles.facetActivePill}
                    transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  />
                )}
                <span className={styles.facetBtnLabel}>
                  <span className={styles.facetName}>全部班级</span>
                </span>
                <span className={styles.facetCount}>{classCounts.all}</span>
              </button>

              {classes.map((c) => {
                const key = String(c.id);
                const count = classCounts.m.get(c.id) ?? 0;
                const active = classFilter === key;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!active && count === 0}
                    className={styles.facetBtn}
                    data-selected={active ? "true" : undefined}
                    onClick={() => {
                      setClassFilter(key);
                      setPage(1);
                      onPick?.();
                    }}
                  >
                    {active && (
                      <m.span
                        layoutId="exam-class-pill"
                        className={styles.facetActivePill}
                        transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      />
                    )}
                    <span className={styles.facetBtnLabel}>
                      <span className={styles.facetName}>{c.name}</span>
                    </span>
                    <span className={styles.facetCount}>{count}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>
        </div>

        <div className={styles.facetSection}>
          <p className={styles.facetHeading}>所属科目</p>
          <LayoutGroup id={`${groupPrefix}-subject-facets`}>
            <div className={styles.facetList}>
              <button
                type="button"
                className={styles.facetBtn}
                data-selected={subjectFilter === "all" ? "true" : undefined}
                onClick={() => {
                  setSubjectFilter("all");
                  setPage(1);
                  onPick?.();
                }}
              >
                {subjectFilter === "all" && (
                  <m.span
                    layoutId="exam-subject-pill"
                    className={styles.facetActivePill}
                    transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  />
                )}
                <span className={styles.facetBtnLabel}>
                  <span className={styles.facetName}>全部科目</span>
                </span>
                <span className={styles.facetCount}>{subjectCounts.all}</span>
              </button>

              {visibleSubjects.map((s) => {
                const key = String(s.id);
                const count = subjectCounts.m.get(s.id) ?? 0;
                const active = subjectFilter === key;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!active && count === 0}
                    className={styles.facetBtn}
                    data-selected={active ? "true" : undefined}
                    onClick={() => {
                      setSubjectFilter(key);
                      setPage(1);
                      onPick?.();
                    }}
                  >
                    {active && (
                      <m.span
                        layoutId="exam-subject-pill"
                        className={styles.facetActivePill}
                        transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      />
                    )}
                    <span className={styles.facetBtnLabel}>
                      <span
                        className={styles.subjectDot}
                        style={{ backgroundColor: s.color }}
                        aria-hidden="true"
                      />
                      <span className={styles.facetName}>{s.name}</span>
                    </span>
                    <span className={styles.facetCount}>{count}</span>
                  </button>
                );
              })}

              {(subjectCounts.none > 0 || subjectFilter === "none") && (
                <button
                  type="button"
                  disabled={subjectFilter !== "none" && subjectCounts.none === 0}
                  className={styles.facetBtn}
                  data-selected={subjectFilter === "none" ? "true" : undefined}
                  onClick={() => {
                    setSubjectFilter("none");
                    setPage(1);
                    onPick?.();
                  }}
                >
                  {subjectFilter === "none" && (
                    <m.span
                      layoutId="exam-subject-pill"
                      className={styles.facetActivePill}
                      transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                    />
                  )}
                  <span className={styles.facetBtnLabel}>
                    <span className={styles.facetName}>未归类</span>
                  </span>
                  <span className={styles.facetCount}>{subjectCounts.none}</span>
                </button>
              )}
            </div>
          </LayoutGroup>
        </div>
      </>
    );
  }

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
        setMobileSearchOpen(false);
        setMobileFilterOpen(false);
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "filter",
      label: "筛选考试",
      icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: hasFacetIndicator,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileSearchOpen(false);
        setMobileFilterOpen(true);
      },
    },
    {
      id: "search",
      label: "搜索考试",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileSearchOpen,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileFilterOpen(false);
        setMobileSearchOpen((prev) => !prev);
      },
    },
    {
      id: "create",
      label: "新建考试",
      icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        router.push(teacherRoutes.newExam());
      },
    },
  ];

  const mainColumnsContent = (
    <div className={styles.columns}>
      <aside className={styles.facetAside} aria-label="考试筛选">
        {facetControls("desktop")}
      </aside>

      <div className={styles.listColumn}>
        {pageItems.length === 0 ? (
          <EmptyState
            icon={<FileText size={20} strokeWidth={1.75} aria-hidden={true} />}
            title="当前条件下暂无考试或练习"
            description="尝试调整状态、班级或科目筛选条件，或直接新建一场考试。"
            action={
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                重置筛选
              </Button>
            }
          />
        ) : (
          <div className={styles.listCard}>
            {pageItems.map((e) => {
              const st = computeExamStatus(e, nowMs);
              const deadlineExpired = isExamDeadlineExpired(e.deadline, nowMs);
              return (
                <div
                  key={e.id}
                  className={styles.examRow}
                  data-archived={st === "archived" ? "true" : undefined}
                >
                  <Link href={teacherRoutes.examStats(e.id)} prefetch={false} className={styles.examMain}>
                    <div className={styles.examTitleLine}>
                      <span className={styles.statusDot} data-status={st} aria-hidden="true" />
                      <span className={styles.examTitle}>{e.name}</span>
                      <span className={styles.statusText} data-status={st}>
                        {STATUS_LABEL[st]}
                      </span>
                    </div>

                    <div className={styles.examMetaLine}>
                      <span>{e.type === "EXAM" ? "考试" : "练习"}</span>
                      {e.subject && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.metaSubject}>
                            {e.subjectColor && (
                              <span
                                className={styles.subjectDot}
                                style={{ backgroundColor: e.subjectColor }}
                                aria-hidden="true"
                              />
                            )}
                            <span>{e.subject}</span>
                          </span>
                        </>
                      )}
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        <span className={styles.metaNum}>{e.questionCount}</span> 题
                      </span>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        <span className={styles.metaNum}>{e.attemptCount}</span> 次作答
                      </span>
                      {e.inProgressCount > 0 && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.metaInProgress}>
                            {e.inProgressCount} 人作答中
                          </span>
                        </>
                      )}
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>{e.classes.map((c) => c.name).join("、") || "未关联班级"}</span>
                      {e.deadline && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={deadlineExpired ? styles.metaExpired : styles.metaDate}>
                            截止 {formatExamDateTime(e.deadline)}
                          </span>
                        </>
                      )}
                      {e.paperName && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span>试卷 {e.paperName}</span>
                        </>
                      )}
                    </div>
                  </Link>

                  <div className={styles.examActions}>
                    <ButtonGroup
                      size="sm"
                      label={`${e.name}操作`}
                      items={
                        st === "archived"
                          ? [
                              {
                                id: "restore",
                                label: "恢复上架",
                                icon: <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />,
                                onSelect: () => void restoreExam(e),
                              },
                            ]
                          : st === "active"
                            ? [
                                {
                                  id: "close",
                                  label: "结束收卷",
                                  icon: <Square size={15} strokeWidth={1.75} aria-hidden={true} />,
                                  onSelect: () =>
                                    setCloseTarget({
                                      id: e.id,
                                      name: e.name,
                                      type: e.type,
                                      classCount: e.classes.length,
                                      inProgressCount: e.inProgressCount,
                                      alreadyClosed: false,
                                    }),
                                },
                              ]
                            : [
                                {
                                  id: "reopen",
                                  label: "继续开放",
                                  icon: <Play size={15} strokeWidth={1.75} aria-hidden={true} />,
                                  disabled: reopeningId === e.id,
                                  onSelect: () => void handleReopenClick(e),
                                },
                              ]
                      }
                      menu={{
                        label: "更多操作",
                        items:
                          st === "archived"
                            ? [
                                {
                                  id: "copy",
                                  label: "复制",
                                  icon: <Copy size={16} strokeWidth={1.75} aria-hidden={true} />,
                                  onSelect: () => openCopyDialog(e),
                                },
                              ]
                            : [
                                ...(st === "closed" && e.inProgressCount > 0
                                  ? [
                                      {
                                        id: "collect",
                                        label: `收缴草稿 (${e.inProgressCount})`,
                                        icon: (
                                          <CheckCheck
                                            size={16}
                                            strokeWidth={1.75}
                                            aria-hidden={true}
                                          />
                                        ),
                                        onSelect: () =>
                                          setCloseTarget({
                                            id: e.id,
                                            name: e.name,
                                            type: e.type,
                                            classCount: e.classes.length,
                                            inProgressCount: e.inProgressCount,
                                            alreadyClosed: true,
                                          }),
                                      },
                                    ]
                                  : []),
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
                                      id: e.id,
                                      name: e.name,
                                      deadline: e.deadline,
                                    }),
                                },
                                {
                                  id: "copy",
                                  label: "复制",
                                  icon: <Copy size={16} strokeWidth={1.75} aria-hidden={true} />,
                                  onSelect: () => openCopyDialog(e),
                                },
                                {
                                  id: "delete",
                                  label: e.attemptCount > 0 ? "下架归档" : "删除考试",
                                  icon: <Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />,
                                  destructive: true,
                                  onSelect: () => setDeleteTarget(e),
                                },
                              ],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className={styles.paginationRow}>
            <span className={styles.paginationSummary}>
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 场
            </span>
            <Pagination
              page={safePage}
              pageCount={totalPages}
              onPageChange={setPage}
              label="考试列表分页"
            />
          </div>
        )}
      </div>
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
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.titleRow}>
            <div className={styles.titleLeft}>
              <h1 className={styles.pageTitle}>考试管理</h1>
              {selectedSubject && (
                <button
                  type="button"
                  className={styles.mobileStatusChip}
                  onClick={() => {
                    setSubjectFilter("all");
                    setPage(1);
                  }}
                  aria-label={`清除科目筛选 ${selectedSubject.name}`}
                >
                  <span
                    className={styles.subjectDot}
                    style={{ backgroundColor: selectedSubject.color }}
                    aria-hidden="true"
                  />
                  <span className={styles.mobileStatusChipText}>{selectedSubject.name}</span>
                  <X size={14} strokeWidth={1.75} aria-hidden="true" />
                </button>
              )}
            </div>

            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>
          </div>

          <div className={styles.desktopToolbar}>
            <div className={`${styles.searchWrap} arcSrLabelField`}>
              <SearchField
                ref={desktopSearchRef}
                label="搜索考试"
                placeholder="搜考试名称、科目或班级（/）"
                value={query}
                onValueChange={(next) => {
                  setQuery(next);
                  setPage(1);
                }}
              />
            </div>

            <div className={`${styles.sortWrap} arcSrLabelField`}>
              <Select
                label="排序方式"
                value={sortBy}
                onValueChange={(v) => setSortBy(v as SortBy)}
                options={[
                  { value: "created", label: "最近创建" },
                  { value: "deadline", label: "截止时间" },
                  { value: "attempts", label: "作答人数" },
                ]}
              />
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => router.push(teacherRoutes.newExam())}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>新建考试</span>
            </Button>
          </div>

          <div className={styles.mobileScopeRow}>
            <SegmentedControl
              label="状态筛选"
              fullWidth
              className={styles.scopeSegmented}
              value={statusFilter}
              onValueChange={(next) => {
                setStatusFilter(next as StatusFilter);
                setPage(1);
              }}
              options={[
                { value: "all_active", label: "有效" },
                { value: "active", label: "进行中" },
                { value: "closed", label: "已结束" },
                { value: "archived", label: "已下架" },
              ]}
            />
          </div>
        </header>

        {isDesktop ? (
          mainColumnsContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="考试列表滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainColumnsContent}
          </ScrollArea>
        )}
      </div>

      <AnimatePresence>
        {mobileSearchOpen && (
          <m.div
            key="mobile-exam-search-overlay"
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
                label="搜索考试"
                placeholder="输入考试名称、科目或班级"
                anchor="center"
                expandedWidth={420}
                maxResults={6}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="近期考试"
                emptyHint="换个关键词或筛选条件再试试。"
                onExpandedChange={(open) => {
                  if (open) {
                    searchExpandedStartedRef.current = true;
                  } else if (searchExpandedStartedRef.current) {
                    searchExpandedStartedRef.current = false;
                    setMobileSearchOpen(false);
                  }
                }}
                onSelect={(item) => {
                  setMobileSearchOpen(false);
                  router.push(teacherRoutes.examStats(item.id));
                }}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <div
        className={styles.floatingRail}
        onPointerEnter={() => setRailHovering(true)}
        onPointerLeave={() => setRailHovering(false)}
        onFocus={() => setRailActivityTick((t) => t + 1)}
      >
        <AnimatePresence>
          {!isDesktop && showBackToTop && !mobileNavOpen && !mobileSearchOpen && (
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
              {hasFacetIndicator && <span className={styles.collapsedDot} aria-hidden="true" />}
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
                label="考试快捷操作栏"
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

      {/* 移动端筛选 BottomSheet */}
      <BottomSheet
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
        title="筛选考试与练习"
        detents={[0.68, 0.94]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStack}>
          {facetControls("sheet", () => setMobileFilterOpen(false))}
          <div className={styles.sheetGroup}>
            <p className={styles.sheetGroupTitle}>排序方式</p>
            <Select
              label="排序方式"
              value={sortBy}
              onValueChange={(v) => setSortBy(v as SortBy)}
              options={[
                { value: "created", label: "最近创建" },
                { value: "deadline", label: "截止时间" },
                { value: "attempts", label: "作答人数" },
              ]}
            />
          </div>
        </div>
      </BottomSheet>

      {/* 复制考试弹窗 */}
      <Dialog open={copyTarget !== null} onOpenChange={(o) => !o && setCopyTarget(null)}>
        <DialogContent
          title="复制发布考试"
          description="克隆原试卷题目快照生成新考试，各场统计成绩互不影响。"
        >
          <form onSubmit={submitCopy} className={styles.formStack}>
            {copyError && (
              <Alert tone="danger" title="无法复制考试" onDismiss={() => setCopyError(null)}>
                {copyError}
              </Alert>
            )}

            <Input
              label="新考试名称"
              value={copyName}
              onChange={(e) => {
                setCopyName(e.target.value);
                setCopyError(null);
              }}
              required
              disabled={copyBusy}
            />

            <div className={styles.sheetGroup}>
              <p className={styles.sheetGroupTitle}>参与班级</p>
              <div className={styles.classGrid}>
                {classes.map((c) => {
                  const checked = copyClassIds.includes(c.id);
                  return (
                    <Checkbox
                      key={c.id}
                      label={c.name}
                      checked={checked}
                      disabled={copyBusy}
                      onCheckedChange={(next) => {
                        if (next === true) {
                          setCopyClassIds((prev) => (prev.includes(c.id) ? prev : [...prev, c.id]));
                        } else {
                          setCopyClassIds((prev) => prev.filter((id) => id !== c.id));
                        }
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <Input
              label="截止时间（可选）"
              type="datetime-local"
              value={copyDeadline}
              onChange={(e) => setCopyDeadline(e.target.value)}
              disabled={copyBusy}
            />

            <div className={styles.dialogFooter}>
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={copyBusy}>
                  取消
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" loading={copyBusy} disabled={copyBusy}>
                确认复制发布
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 结束收卷 / 收缴草稿 / 继续开放 / 修改截止时间弹窗 */}
      <CloseExamDialog
        target={closeTarget}
        onOpenChange={(open) => {
          if (!open) setCloseTarget(null);
        }}
        onDone={(result) => {
          toast({ type: "success", title: formatCloseExamToast(result) });
          void reloadExams();
        }}
      />

      <ReopenExamDialog
        target={reopenTarget}
        onOpenChange={(open) => {
          if (!open) setReopenTarget(null);
        }}
        onDone={(result) => {
          toast({ type: "success", title: `已继续开放「${result.examName}」` });
          void reloadExams();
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
          void reloadExams();
        }}
      />

      {/* 下架 / 删除确认弹窗 */}
      <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title={
            deleteTarget
              ? `${deleteTarget.attemptCount > 0 ? "下架" : "删除"}「${deleteTarget.name}」？`
              : "删除考试"
          }
          description={
            deleteTarget && deleteTarget.attemptCount > 0
              ? "已有学生作答，将转为下架归档状态；历史成绩完整保留且可随时恢复上架。"
              : "尚无作答记录，将彻底删除该场考试。"
          }
        >
          {deleteTarget && (
            <div className={styles.deleteDialogActions}>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  关闭
                </Button>
              </DialogClose>
              <ConfirmMorph
                label={deleteTarget.attemptCount > 0 ? "下架归档" : "彻底删除"}
                icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />}
                prompt={deleteTarget.attemptCount > 0 ? "确认下架归档？" : "确认彻底删除？"}
                confirmLabel="确认"
                cancelLabel="取消"
                pendingLabel="处理中"
                doneLabel="已完成"
                errorLabel="操作失败"
                retryLabel="重试"
                tone="danger"
                confirmMode="press"
                onConfirm={() => executeDeleteExam(deleteTarget)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TeacherShell>
  );
}
