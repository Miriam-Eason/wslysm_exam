"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUp,
  BookMarked,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileUp,
  FolderOpen,
  Info,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, useReducedMotion } from "motion/react";
import { m, useLazyMount } from "@/components/motion";
import { ActionSwap } from "@/components/arc/action-swap/action-swap";
import { AvatarGroup } from "@/components/arc/avatar-group/avatar-group";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogClose, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  ExpandingButtonGroup,
  type ExpandingButtonGroupItem,
} from "@/components/arc/expanding-button-group/expanding-button-group";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { Input } from "@/components/arc/input/input";
import { Pagination } from "@/components/arc/pagination/pagination";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Select } from "@/components/arc/select/select";
import { Switch } from "@/components/arc/switch/switch";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import { ChapterPanel } from "@/components/teacher/banks/chapter-panel";
const ResourceShareDialog = dynamic(
  () =>
    import("@/components/teacher/shared/resource-share-dialog").then(
      (mod) => mod.ResourceShareDialog,
    ),
  { ssr: false },
);
import {
  buildCollaboratorAvatars,
  formatShareSummaryText,
} from "@/components/teacher/shared/share-helpers";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  answerSummary,
  type Diff,
  type QType,
} from "@/lib/question";
const ImportQuestionsContent = dynamic(
  () =>
    import("./import-questions-content").then((mod) => mod.ImportQuestionsContent),
  { ssr: false },
);
import { QuestionFormContent } from "./question-form-content";
import type { BankDetailMeta, BankDetailQuestion, FacetBucket } from "./types";
import styles from "./bank-detail-workspace.module.css";

const RAIL_IDLE_MS = 5000;

const DIFF_DOT_CLASS: Record<Diff, string> = {
  EASY: styles.dotSuccess,
  MEDIUM: styles.dotWarning,
  HARD: styles.dotDanger,
};

export function BankDetailWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  bank,
  courseChapters,
  questions,
  units,
  knowledgePoints,
  typeCounts,
  difficultyCounts,
  filterQuery,
  filterType,
  filterDifficulty,
  filterUnit,
  filterKnowledgePoint,
  page,
  totalPages,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  bank: BankDetailMeta;
  courseChapters: { id: number; name: string }[];
  questions: BankDetailQuestion[];
  units: FacetBucket[];
  knowledgePoints: FacetBucket[];
  typeCounts: { value: string; count: number }[];
  difficultyCounts: { value: string; count: number }[];
  filterQuery: string;
  filterType: string;
  filterDifficulty: string;
  filterUnit: string;
  filterKnowledgePoint: string;
  page: number;
  totalPages: number;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [queryInput, setQueryInput] = useState(filterQuery);
  const [prevFilterQuery, setPrevFilterQuery] = useState(filterQuery);
  if (filterQuery !== prevFilterQuery) {
    setPrevFilterQuery(filterQuery);
    setQueryInput(filterQuery);
  }
  const [saved, setSaved] = useState(bank.initialSaved);
  const [expandAll, setExpandAll] = useState(false);
  const [expandedIds, setExpandedIds] = useState<number[]>([]);

  // 批量模式
  const [batchMode, setBatchMode] = useState(false);
  const [rawSelectedIds, setRawSelectedIds] = useState<number[]>([]);
  const selectedIds = useMemo(() => {
    const valid = new Set(questions.map((q) => q.id));
    return rawSelectedIds.filter((id) => valid.has(id));
  }, [questions, rawSelectedIds]);

  // 弹窗与抽屉状态
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BankDetailQuestion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BankDetailQuestion | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const importMounted = useLazyMount(importOpen);
  const shareDialogMounted = useLazyMount(shareOpen);
  const [batchMetaOpen, setBatchMetaOpen] = useState(false);
  const [batchMetaBusy, setBatchMetaBusy] = useState(false);
  const [batchUnitMode, setBatchUnitMode] = useState<"keep" | "set" | "clear">("keep");
  const [batchUnitValue, setBatchUnitValue] = useState("");
  const [batchKpMode, setBatchKpMode] = useState<"keep" | "set" | "clear">("keep");
  const [batchKpValue, setBatchKpValue] = useState("");
  const [batchDifficulty, setBatchDifficulty] = useState<"__KEEP__" | Diff>("__KEEP__");

  // 移动端浮层与滚动控制
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  const typeCountMap = useMemo(() => {
    const map = new Map<string, number>();
    typeCounts.forEach((t) => map.set(t.value, t.count));
    return map;
  }, [typeCounts]);

  const diffCountMap = useMemo(() => {
    const map = new Map<string, number>();
    difficultyCounts.forEach((d) => map.set(d.value, d.count));
    return map;
  }, [difficultyCounts]);

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileFilterOpen ||
    mobileSearchOpen ||
    chapterOpen ||
    shareOpen ||
    formOpen ||
    importOpen ||
    batchMetaOpen ||
    deleteTarget !== null;

  const hasBatchBar = bank.canWrite && selectedIds.length > 0;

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
      } else if (e.key === "Escape" && mobileSearchOpen) {
        setMobileSearchOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDesktop, mobileSearchOpen]);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const frame = window.requestAnimationFrame(() => {
      mobileSearchRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileSearchOpen]);

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen || hasBatchBar) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, hasBatchBar, railActivityTick]);

  function handleMobileScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;
    setShowBackToTop(top > 180);

    if (anyMobileOverlayOpen || hasBatchBar) return;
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

  function navigate(overrides: {
    q?: string;
    type?: string;
    difficulty?: string;
    unit?: string;
    knowledgePoint?: string;
    page?: number;
  }) {
    const sp = new URLSearchParams();
    const nextQ = overrides.q ?? filterQuery;
    const nextType = overrides.type ?? filterType;
    const nextDiff = overrides.difficulty ?? filterDifficulty;
    const nextUnit = overrides.unit ?? filterUnit;
    const nextKp = overrides.knowledgePoint ?? filterKnowledgePoint;
    const nextPage = overrides.page ?? 1;

    if (nextQ) sp.set("q", nextQ);
    if (nextType) sp.set("type", nextType);
    if (nextDiff) sp.set("difficulty", nextDiff);
    if (nextUnit) sp.set("unit", nextUnit);
    if (nextKp) sp.set("knowledgePoint", nextKp);
    if (nextPage > 1) sp.set("page", String(nextPage));

    const qs = sp.toString();
    router.push(`${teacherRoutes.bankDetail(bank.id)}${qs ? `?${qs}` : ""}`);
  }

  function toggleRowExpand(id: number) {
    if (expandAll) return;
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function toggleSave() {
    const res = await fetch(`/api/banks/${bank.id}/save`, {
      method: saved ? "DELETE" : "POST",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "操作失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    const next = !saved;
    setSaved(next);
    toast({
      type: "success",
      title: next ? "已收藏引用至「我的题库」" : "已取消收藏引用",
    });
  }

  async function copyToMine() {
    const res = await fetch(`/api/banks/${bank.id}/copy`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "复制失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({
      type: "success",
      title: "已创建个人私有副本，正在打开…",
      action: {
        label: "立即查看",
        onClick: () => router.push(teacherRoutes.bankDetail(json.data.id)),
      },
    });
    router.push(teacherRoutes.bankDetail(json.data.id));
  }

  async function downloadTemplate(): Promise<boolean> {
    try {
      const res = await fetch(`/api/banks/${bank.id}/questions/template`);
      if (!res.ok) {
        toast({ type: "error", title: "模板下载失败，请重试" });
        return false;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const cd = res.headers.get("content-disposition") ?? "";
      const match = cd.match(/filename\*=UTF-8''(.+)/);
      a.download = match ? decodeURIComponent(match[1]) : "题目导入模板.xlsx";
      a.click();
      URL.revokeObjectURL(url);
      toast({ type: "success", title: "已下载题目导入模板" });
      return true;
    } catch {
      toast({ type: "error", title: "模板下载失败，请检查网络连接" });
      return false;
    }
  }

  async function executeDeleteQuestion(target: BankDetailQuestion) {
    const res = await fetch(`/api/questions/${target.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "删除失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    setDeleteTarget(null);
    setRawSelectedIds((prev) => prev.filter((id) => id !== target.id));
    toast({ type: "success", title: "题目已删除" });
    router.refresh();
  }

  async function submitBatchMeta(e: React.FormEvent) {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      action: "updateMeta",
      questionIds: selectedIds,
    };
    if (batchUnitMode === "set") payload.unit = batchUnitValue.trim() || null;
    if (batchUnitMode === "clear") payload.unit = null;
    if (batchKpMode === "set") payload.knowledgePoint = batchKpValue.trim() || null;
    if (batchKpMode === "clear") payload.knowledgePoint = null;
    if (batchDifficulty !== "__KEEP__") payload.difficulty = batchDifficulty;

    if (
      payload.unit === undefined &&
      payload.knowledgePoint === undefined &&
      payload.difficulty === undefined
    ) {
      toast({ type: "warning", title: "请至少选择一项要修改的维度或难度" });
      return;
    }

    setBatchMetaBusy(true);
    try {
      const res = await fetch(`/api/banks/${bank.id}/questions/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "批量修改失败");
      }
      toast({ type: "success", title: `已更新 ${json.data.affected} 道题目` });
      setBatchMetaOpen(false);
      setRawSelectedIds([]);
      router.refresh();
    } catch (err) {
      toast({
        type: "error",
        title: err instanceof Error ? err.message : "批量修改失败",
      });
    } finally {
      setBatchMetaBusy(false);
    }
  }

  async function confirmBatchDelete() {
    const res = await fetch(`/api/banks/${bank.id}/questions/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", questionIds: selectedIds }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "批量删除失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({ type: "success", title: `已删除 ${json.data.affected} 道题目` });
    setRawSelectedIds([]);
    setBatchMode(false);
    router.refresh();
  }

  const hasActiveFilters =
    Boolean(filterQuery) ||
    Boolean(filterType) ||
    Boolean(filterDifficulty) ||
    Boolean(filterUnit) ||
    Boolean(filterKnowledgePoint);

  const allOnPageSelected =
    questions.length > 0 && questions.every((q) => selectedIds.includes(q.id));

  const subjectOption =
    bank.subjectId != null && bank.subjectName
      ? {
          id: bank.subjectId,
          name: bank.subjectName,
          color: bank.subjectColor ?? "var(--accent)",
        }
      : null;

  const toolItems: ExpandingButtonGroupItem[] = [
    ...(bank.canWrite
      ? [
          {
            id: "batch",
            label: batchMode ? "退出批量" : "批量管理",
            icon: <ListChecks size={16} strokeWidth={1.75} />,
            onSelect: () => {
              setBatchMode((prev) => {
                if (prev) setRawSelectedIds([]);
                return !prev;
              });
              return false;
            },
          } satisfies ExpandingButtonGroupItem,
        ]
      : []),
    ...(subjectOption && bank.canManageChapters
      ? [
          {
            id: "chapters",
            label: "课程章节",
            icon: <BookMarked size={16} strokeWidth={1.75} />,
            onSelect: () => {
              setChapterOpen(true);
              return false;
            },
          } satisfies ExpandingButtonGroupItem,
        ]
      : []),
    ...(bank.canWrite
      ? [
          {
            id: "import",
            label: "批量导入",
            icon: <FileUp size={16} strokeWidth={1.75} />,
            onSelect: () => {
              setImportOpen(true);
              return false;
            },
          } satisfies ExpandingButtonGroupItem,
          {
            id: "template",
            label: "下载模板",
            icon: <Download size={16} strokeWidth={1.75} />,
            doneLabel: "已下载",
            onSelect: () => downloadTemplate(),
          } satisfies ExpandingButtonGroupItem,
        ]
      : []),
  ];

  const facetControls = (groupKey: string, onAfterPick?: () => void) => (
    <>
      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>题型</p>
        <LayoutGroup id={`type-filter-${groupKey}`}>
          <div className={styles.facetList}>
            <button
              type="button"
              className={styles.facetBtn}
              data-selected={!filterType ? "true" : undefined}
              onClick={() => {
                navigate({ type: "" });
                onAfterPick?.();
              }}
            >
              {!filterType && (
                <m.span
                  layoutId={`type-pill-${groupKey}`}
                  className={styles.facetActivePill}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  aria-hidden="true"
                />
              )}
              <span className={styles.facetName}>全部题型</span>
              <span className={styles.facetCount}>{bank.allBankTotal}</span>
            </button>

            {QUESTION_TYPES.map((t) => {
              const count = typeCountMap.get(t) ?? 0;
              const selected = filterType === t;
              const disabled = count === 0 && !selected;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={disabled}
                  className={styles.facetBtn}
                  data-selected={selected ? "true" : undefined}
                  onClick={() => {
                    navigate({ type: t });
                    onAfterPick?.();
                  }}
                >
                  {selected && (
                    <m.span
                      layoutId={`type-pill-${groupKey}`}
                      className={styles.facetActivePill}
                      transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.facetName}>{QUESTION_TYPE_LABELS[t]}</span>
                  <span className={styles.facetCount}>{count}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>难度</p>
        <LayoutGroup id={`diff-filter-${groupKey}`}>
          <div className={styles.facetList}>
            <button
              type="button"
              className={styles.facetBtn}
              data-selected={!filterDifficulty ? "true" : undefined}
              onClick={() => {
                navigate({ difficulty: "" });
                onAfterPick?.();
              }}
            >
              {!filterDifficulty && (
                <m.span
                  layoutId={`diff-pill-${groupKey}`}
                  className={styles.facetActivePill}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  aria-hidden="true"
                />
              )}
              <span className={styles.facetName}>全部难度</span>
              <span className={styles.facetCount}>{bank.allBankTotal}</span>
            </button>

            {DIFFICULTIES.map((d) => {
              const count = diffCountMap.get(d) ?? 0;
              const selected = filterDifficulty === d;
              const disabled = count === 0 && !selected;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={disabled}
                  className={styles.facetBtn}
                  data-selected={selected ? "true" : undefined}
                  onClick={() => {
                    navigate({ difficulty: d });
                    onAfterPick?.();
                  }}
                >
                  {selected && (
                    <m.span
                      layoutId={`diff-pill-${groupKey}`}
                      className={styles.facetActivePill}
                      transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.facetBtnLabel}>
                    <span className={`${styles.dot6} ${DIFF_DOT_CLASS[d]}`} aria-hidden="true" />
                    <span className={styles.facetName}>{DIFFICULTY_LABELS[d]}</span>
                  </span>
                  <span className={styles.facetCount}>{count}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>章节 / 单元</p>
        <LayoutGroup id={`unit-filter-${groupKey}`}>
          <div className={styles.facetList}>
            <button
              type="button"
              className={styles.facetBtn}
              data-selected={!filterUnit ? "true" : undefined}
              onClick={() => {
                navigate({ unit: "" });
                onAfterPick?.();
              }}
            >
              {!filterUnit && (
                <m.span
                  layoutId={`unit-pill-${groupKey}`}
                  className={styles.facetActivePill}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  aria-hidden="true"
                />
              )}
              <span className={styles.facetName}>全部章节</span>
              <span className={styles.facetCount}>{bank.allBankTotal}</span>
            </button>

            {units.map((u) => {
              const val = u.value || "__EMPTY__";
              const label = u.value || "未标注单元";
              const selected = filterUnit === val;
              return (
                <button
                  key={val}
                  type="button"
                  className={styles.facetBtn}
                  data-selected={selected ? "true" : undefined}
                  onClick={() => {
                    navigate({ unit: val });
                    onAfterPick?.();
                  }}
                >
                  {selected && (
                    <m.span
                      layoutId={`unit-pill-${groupKey}`}
                      className={styles.facetActivePill}
                      transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.facetName}>{label}</span>
                  <span className={styles.facetCount}>{u.count}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>
    </>
  );

  const kpOptions = [
    { value: "__ALL__", label: "全部知识点" },
    ...knowledgePoints.map((kp) => ({
      value: kp.value || "__EMPTY__",
      label: `${kp.value || "未标注知识点"} (${kp.count})`,
    })),
  ];

  const mainColumnsContent = (
    <div className={styles.columns}>
      <aside className={styles.facetAside} aria-label="题目筛选">
        {facetControls("desktop")}
      </aside>

      <div className={styles.listColumn}>
        {bank.canWrite && batchMode && questions.length > 0 && (
          <div className={styles.batchSelectHeader}>
            <Checkbox
              label={`全选本页（${questions.length} 题）`}
              checked={allOnPageSelected}
              onCheckedChange={(checked) =>
                setRawSelectedIds(checked === true ? questions.map((q) => q.id) : [])
              }
            />
            <span>
              已选 <span className={styles.metaNum}>{selectedIds.length}</span> 题
            </span>
          </div>
        )}

        {questions.length === 0 ? (
          <div className={styles.listCard}>
            <EmptyState
              icon={<FolderOpen size={20} strokeWidth={1.75} aria-hidden={true} />}
              title={hasActiveFilters ? "没有符合条件的题目" : "题库暂无题目"}
              description={
                hasActiveFilters
                  ? "调整左侧筛选条件或清空搜索关键词再试。"
                  : bank.canWrite
                    ? "点击新建题目，或批量导入 Excel 开始建库。"
                    : "该共享题库暂未收录题目。"
              }
              action={
                hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setQueryInput("");
                      router.push(teacherRoutes.bankDetail(bank.id));
                    }}
                  >
                    清除全部筛选
                  </Button>
                ) : bank.canWrite ? (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => {
                      setEditing(null);
                      setFormOpen(true);
                    }}
                  >
                    新建题目
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className={styles.listCard} role="list" aria-label="题目列表">
            {questions.map((q) => {
              const checked = selectedIds.includes(q.id);
              const isExpanded = expandAll || expandedIds.includes(q.id);
              const showCheckbox = bank.canWrite && (batchMode || selectedIds.length > 0);

              return (
                <div key={q.id} className={styles.questionRow} role="listitem">
                  <div className={styles.rowLeft}>
                    {showCheckbox && (
                      <div className={styles.checkboxSlot}>
                        <Checkbox
                          aria-label={`选择题目 ${q.id}`}
                          checked={checked}
                          onCheckedChange={(next) => {
                            if (next === true) {
                              setRawSelectedIds((prev) =>
                                prev.includes(q.id) ? prev : [...prev, q.id],
                              );
                            } else {
                              setRawSelectedIds((prev) => prev.filter((id) => id !== q.id));
                            }
                          }}
                        />
                      </div>
                    )}

                    <div className={styles.questionMain}>
                      <button
                        type="button"
                        className={styles.questionTrigger}
                        aria-expanded={isExpanded}
                        onClick={() => toggleRowExpand(q.id)}
                      >
                        <div className={styles.qMetaLine}>
                          <span className={styles.qTypeText}>{QUESTION_TYPE_LABELS[q.type]}</span>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.qDiffLabel}>
                            <span
                              className={`${styles.dot6} ${DIFF_DOT_CLASS[q.difficulty]}`}
                              aria-hidden="true"
                            />
                            <span>{DIFFICULTY_LABELS[q.difficulty]}</span>
                          </span>
                          {q.unit && (
                            <>
                              <span className={styles.metaDot} aria-hidden="true">
                                ·
                              </span>
                              <span>{q.unit}</span>
                            </>
                          )}
                          {q.knowledgePoint && (
                            <>
                              <span className={styles.metaDot} aria-hidden="true">
                                ·
                              </span>
                              <span>{q.knowledgePoint}</span>
                            </>
                          )}
                        </div>

                        <p className={styles.qStem}>{q.stem}</p>

                        {!isExpanded && (
                          <p className={styles.qAnswerSummary}>
                            答案：
                            <span className={styles.qAnswerValue}>
                              {answerSummary(q.type, q.options, q.answer)}
                            </span>
                          </p>
                        )}
                      </button>

                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <m.div
                            key="details"
                            className={styles.qExpandClip}
                            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={
                              reduced
                                ? { opacity: 0, transition: { duration: 0 } }
                                : {
                                    height: 0,
                                    opacity: 0,
                                    transition: {
                                      height: motionTokens.spring.smooth,
                                      opacity: {
                                        duration: motionTokens.duration.exit,
                                        ease: [...motionTokens.ease.exit],
                                      },
                                    },
                                  }
                            }
                            transition={
                              reduced
                                ? { duration: 0 }
                                : {
                                    height: motionTokens.spring.smooth,
                                    opacity: {
                                      duration: motionTokens.duration.standard,
                                      ease: [...motionTokens.ease.enter],
                                    },
                                  }
                            }
                          >
                            <div className={styles.qDetailsBody}>
                              {(q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") &&
                                q.options && (
                                  <div className={styles.optionsList}>
                                    {q.options.map((o) => {
                                      const correct = ((q.answer as string[]) ?? []).includes(
                                        o.key,
                                      );
                                      return (
                                        <div
                                          key={o.key}
                                          className={styles.optionItem}
                                          data-correct={correct ? "true" : undefined}
                                        >
                                          <span className={styles.optionCheckSlot}>
                                            {correct ? (
                                              <Check
                                                size={14}
                                                strokeWidth={1.75}
                                                aria-hidden={true}
                                              />
                                            ) : null}
                                          </span>
                                          <span>
                                            {o.key}. {o.text}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                              {(q.type === "TRUE_FALSE" || q.type === "FILL_BLANK") && (
                                <p className={styles.qAnswerSummary}>
                                  正确答案：
                                  <span className={styles.qAnswerValue}>
                                    {answerSummary(q.type, q.options, q.answer)}
                                  </span>
                                </p>
                              )}

                              {q.analysis && (
                                <p className={styles.qAnalysis}>解析：{q.analysis}</p>
                              )}
                            </div>
                          </m.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <div className={styles.rowActions}>
                    {bank.canWrite ? (
                      <ButtonGroup
                        size="sm"
                        collapseLabels={!isDesktop}
                        label={`题目 ${q.id} 操作`}
                        items={[
                          {
                            id: "toggle",
                            label: isExpanded ? "收起" : "展开",
                            reserve: ["展开", "收起"],
                            icon: isExpanded ? (
                              <ChevronUp size={14} strokeWidth={1.75} />
                            ) : (
                              <ChevronDown size={14} strokeWidth={1.75} />
                            ),
                            onSelect: () => toggleRowExpand(q.id),
                            disabled: expandAll,
                          },
                          {
                            id: "edit",
                            label: "编辑",
                            icon: <Pencil size={14} strokeWidth={1.75} />,
                            onSelect: () => {
                              setEditing(q);
                              setFormOpen(true);
                            },
                          },
                        ]}
                        menu={{
                          label: "更多操作",
                          items: [
                            {
                              id: "delete",
                              label: "删除题目",
                              icon: <Trash2 size={14} strokeWidth={1.75} />,
                              destructive: true,
                              onSelect: () => setDeleteTarget(q),
                            },
                          ],
                        }}
                      />
                    ) : (
                      !expandAll && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => toggleRowExpand(q.id)}
                        >
                          {isExpanded ? (
                            <ChevronUp size={14} strokeWidth={1.75} aria-hidden={true} />
                          ) : (
                            <ChevronDown size={14} strokeWidth={1.75} aria-hidden={true} />
                          )}
                          <span>{isExpanded ? "收起" : "展开"}</span>
                        </Button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className={styles.paginationRow}>
            <span className={styles.paginationSummary}>
              第 {page} / {totalPages} 页 · 共 {bank.filteredTotal} 道题
            </span>
            <Pagination
              page={page}
              pageCount={totalPages}
              onPageChange={(nextPage) => navigate({ page: nextPage })}
              label="题目分页"
            />
          </div>
        )}
      </div>
    </div>
  );

  const mobileRailItems: FloatingButtonGroupItem[] = [
    {
      id: "nav",
      label: mobileNavOpen ? "关闭功能切换" : "切换功能区",
      icon: <IconMorph name="menu" state={mobileNavOpen} size={20} strokeWidth={1.75} />,
      pressed: mobileNavOpen,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "filter",
      label: "筛选与工具",
      icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: hasActiveFilters || batchMode,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileFilterOpen(true);
      },
    },
    ...(subjectOption && bank.canManageChapters
      ? [
          {
            id: "chapters",
            label: `${subjectOption.name} · 课程章节`,
            icon: <BookMarked size={20} strokeWidth={1.75} aria-hidden={true} />,
            pressed: chapterOpen,
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setChapterOpen(true);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : []),
    { type: "separator", id: "sep-1" },
    {
      id: "search",
      label: "搜索题目",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileSearchOpen || Boolean(filterQuery),
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileSearchOpen(true);
      },
    },
    ...(bank.canWrite
      ? [
          {
            id: "create",
            label: "新建题目",
            icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setEditing(null);
              setFormOpen(true);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : []),
  ];

  const questionFormBody = (
    <QuestionFormContent
      key={editing ? `edit-${editing.id}` : "new-question"}
      bankId={bank.id}
      question={editing}
      courseChapters={courseChapters}
      onCancel={() => setFormOpen(false)}
      onSaved={async (msg) => {
        setFormOpen(false);
        toast({ type: "success", title: msg });
        router.refresh();
      }}
    />
  );

  const importBody = importMounted ? (
    <ImportQuestionsContent
      bankId={bank.id}
      onBusyChange={setImportBusy}
      onDownloadTemplate={async () => {
        await downloadTemplate();
      }}
      onClose={() => setImportOpen(false)}
      onImported={(createdCount) => {
        if (createdCount > 0) {
          toast({ type: "success", title: `已成功导入 ${createdCount} 道题目` });
        }
        router.refresh();
      }}
    />
  ) : null;

  const batchMetaBody = (
    <form onSubmit={submitBatchMeta} className={styles.batchForm}>
      <div className={styles.batchRow}>
        <span className={styles.sheetGroupTitle}>所属章节 / 单元</span>
        <div className={styles.batchRowInputs}>
          <div className="arcSrLabelField">
            <Select
              label="章节修改方式"
              value={batchUnitMode}
              onValueChange={(v) => setBatchUnitMode(v as "keep" | "set" | "clear")}
              options={[
                { value: "keep", label: "保持不变" },
                { value: "set", label: "统一设为" },
                { value: "clear", label: "清空章节" },
              ]}
            />
          </div>
          {batchUnitMode === "set" && (
            <div className="arcSrLabelField">
              <Input
                label="目标章节名称"
                value={batchUnitValue}
                onChange={(e) => setBatchUnitValue(e.target.value)}
                placeholder="输入或参考大纲章节名称"
                maxLength={100}
                disabled={batchMetaBusy}
              />
            </div>
          )}
        </div>
      </div>

      <div className={styles.batchRow}>
        <span className={styles.sheetGroupTitle}>知识点</span>
        <div className={styles.batchRowInputs}>
          <div className="arcSrLabelField">
            <Select
              label="知识点修改方式"
              value={batchKpMode}
              onValueChange={(v) => setBatchKpMode(v as "keep" | "set" | "clear")}
              options={[
                { value: "keep", label: "保持不变" },
                { value: "set", label: "统一设为" },
                { value: "clear", label: "清空知识点" },
              ]}
            />
          </div>
          {batchKpMode === "set" && (
            <div className="arcSrLabelField">
              <Input
                label="目标知识点名称"
                value={batchKpValue}
                onChange={(e) => setBatchKpValue(e.target.value)}
                placeholder="输入知识点名称"
                maxLength={100}
                disabled={batchMetaBusy}
              />
            </div>
          )}
        </div>
      </div>

      <div className={styles.batchRow}>
        <Select
          label="题目难度"
          value={batchDifficulty}
          onValueChange={(v) => setBatchDifficulty(v as "__KEEP__" | Diff)}
          options={[
            { value: "__KEEP__", label: "保持不变" },
            ...DIFFICULTIES.map((d) => ({
              value: d,
              label: DIFFICULTY_LABELS[d],
            })),
          ]}
        />
      </div>

      <div className={styles.dialogFooter}>
        <Button
          type="button"
          variant="secondary"
          disabled={batchMetaBusy}
          onClick={() => setBatchMetaOpen(false)}
        >
          取消
        </Button>
        <Button type="submit" variant="primary" loading={batchMetaBusy} disabled={batchMetaBusy}>
          确认修改
        </Button>
      </div>
    </form>
  );

  const shareSummaryText = formatShareSummaryText({
    origin: bank.isOwner ? "own" : "shared",
    accessRole: bank.accessRole,
    ownerName: bank.ownerName,
    departmentShareNames: bank.departmentShareNames,
    memberCount: bank.membersPreview.length,
  });

  const collaboratorAvatars = buildCollaboratorAvatars(
    { name: bank.ownerName, departmentName: bank.ownerDepartmentName },
    bank.membersPreview,
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="banks"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
      mobileBackHref={teacherRoutes.banks()}
      mobileBackLabel="返回题库管理"
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          {/* 桌面端：面包屑 + 标题行 + 工具栏 */}
          <div className={styles.desktopHeaderTop}>
            <Breadcrumb
              ariaLabel="题库导航"
              items={[
                { label: "题库管理", href: teacherRoutes.banks() },
                { label: bank.name },
              ]}
            />

            <div className={styles.titleRow}>
              <div className={styles.titleBlock}>
                <h1 className={styles.pageTitle}>{bank.name}</h1>
                <div className={styles.metaLine}>
                  <span>
                    共 <span className={styles.metaNum}>{bank.allBankTotal}</span> 题
                  </span>
                  {hasActiveFilters && (
                    <>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        匹配 <span className={styles.metaNum}>{bank.filteredTotal}</span> 题
                      </span>
                    </>
                  )}
                  {bank.subjectName && (
                    <>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span className={styles.metaSubject}>
                        <span
                          className={styles.dot6}
                          style={{ backgroundColor: bank.subjectColor ?? "var(--accent)" }}
                          aria-hidden="true"
                        />
                        <span>{bank.subjectName}</span>
                      </span>
                    </>
                  )}
                  <span className={styles.metaDot} aria-hidden="true">
                    ·
                  </span>
                  <span>{shareSummaryText}</span>
                  {bank.allowSelfPractice && (
                    <>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span className={styles.metaStatusSuccess}>
                        <span className={`${styles.dot6} ${styles.dotSuccess}`} aria-hidden="true" />
                        <span>自主刷题</span>
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className={styles.headerActionsGroup}>
                <button
                  type="button"
                  className={styles.collabClusterBtn}
                  onClick={() => setShareOpen(true)}
                  aria-label="查看或管理协作成员"
                  title="查看或管理共享设置"
                >
                  <AvatarGroup
                    members={collaboratorAvatars}
                    max={4}
                    size="sm"
                    label="题库协作成员"
                  />
                </button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShareOpen(true)}
                >
                  <Share2 size={14} strokeWidth={1.75} aria-hidden={true} />
                  <span>共享</span>
                </Button>

                {!bank.isOwner && (
                  <div className={styles.readonlyActions}>
                    <ActionSwap
                      size="sm"
                      value={saved ? "saved" : "unsaved"}
                      failureLabel="请重试"
                      states={[
                        {
                          id: "unsaved",
                          label: "收藏",
                          icon: <Bookmark size={16} strokeWidth={1.75} />,
                          tone: "neutral",
                          pendingLabel: "取消中",
                        },
                        {
                          id: "saved",
                          label: "已收藏",
                          icon: <BookmarkCheck size={16} strokeWidth={1.75} />,
                          tone: "success",
                          pendingLabel: "收藏中",
                        },
                      ]}
                      onAction={toggleSave}
                    />
                    <ActionSwap
                      size="sm"
                      failureLabel="请重试"
                      states={[
                        {
                          id: "idle",
                          label: "添加副本",
                          icon: <Copy size={16} strokeWidth={1.75} />,
                          tone: "neutral",
                        },
                        {
                          id: "copied",
                          label: "已添加",
                          icon: <Check size={16} strokeWidth={1.75} />,
                          tone: "success",
                          pendingLabel: "复制中",
                          holdFor: 2000,
                        },
                      ]}
                      onAction={(next) => (next.id === "copied" ? copyToMine() : undefined)}
                    />
                    <Tooltip
                      side="top"
                      content="收藏：加入「我的题库」并同步用于组卷与刷题；添加副本：复制为个人独立题库。"
                    >
                      <button
                        type="button"
                        className={styles.helpIconBtn}
                        aria-label="共享题库操作说明"
                      >
                        <Info size={16} strokeWidth={1.75} aria-hidden={true} />
                      </button>
                    </Tooltip>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className={styles.desktopToolbar}>
            <div className={styles.toolbarLeft}>
              <form
                className={`${styles.searchForm} arcSrLabelField`}
                onSubmit={(e) => {
                  e.preventDefault();
                  navigate({ q: queryInput.trim() });
                }}
              >
                <SearchField
                  ref={desktopSearchRef}
                  label="搜索题目"
                  placeholder="搜索题干、单元或知识点（/）"
                  value={queryInput}
                  onValueChange={(next) => {
                    setQueryInput(next);
                    if (next === "" && filterQuery !== "") {
                      navigate({ q: "" });
                    }
                  }}
                />
              </form>

              <div className={`${styles.kpSelectWrap} arcSrLabelField`}>
                <Select
                  label="知识点筛选"
                  value={filterKnowledgePoint || "__ALL__"}
                  onValueChange={(v) => navigate({ knowledgePoint: v === "__ALL__" ? "" : v })}
                  options={kpOptions}
                />
              </div>

              <div className={styles.expandSwitchWrap}>
                <span id="expand-all-label" className={styles.expandSwitchLabel}>
                  展开全部
                </span>
                <Switch
                  aria-labelledby="expand-all-label"
                  checked={expandAll}
                  onCheckedChange={setExpandAll}
                />
              </div>
            </div>

            <div className={styles.toolbarRight}>
              {toolItems.length > 0 && (
                <ExpandingButtonGroup
                  size="md"
                  label="题库工具"
                  defaultExpanded={bank.canWrite ? "batch" : "chapters"}
                  items={toolItems}
                />
              )}

              {bank.canWrite && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>新建题目</span>
                </Button>
              )}
            </div>
          </div>

          {/* 移动端顶部固定条 */}
          <div className={styles.mobileHeaderBar}>
            <div className={styles.mobileHeaderLeft}>
              <Link href={teacherRoutes.banks()} prefetch={false} className={styles.mobileBackLink} aria-label="返回题库管理">
                <ArrowLeft size={18} strokeWidth={1.75} aria-hidden={true} />
              </Link>
              <div className={styles.mobileTitleGroup}>
                <h1 className={styles.mobileTitle}>{bank.name}</h1>
                <span className={styles.mobileSubtitle}>
                  共 {bank.allBankTotal} 题
                  {hasActiveFilters ? ` · 匹配 ${bank.filteredTotal} 题` : ""}
                </span>
              </div>
            </div>

            <div className={styles.mobileHeaderRight}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="共享设置"
                onClick={() => setShareOpen(true)}
              >
                <Share2 size={15} strokeWidth={1.75} aria-hidden={true} />
              </Button>
              {!bank.isOwner && (
                <ActionSwap
                  size="sm"
                  value={saved ? "saved" : "unsaved"}
                  failureLabel="重试"
                  states={[
                    {
                      id: "unsaved",
                      label: "收藏",
                      icon: <Bookmark size={14} strokeWidth={1.75} />,
                      tone: "neutral",
                    },
                    {
                      id: "saved",
                      label: "已收藏",
                      icon: <BookmarkCheck size={14} strokeWidth={1.75} />,
                      tone: "success",
                    },
                  ]}
                  onAction={toggleSave}
                />
              )}
              <MobileUserMenuButton />
            </div>
          </div>

          {hasActiveFilters && (
            <div className={styles.mobileActiveFilters}>
              {filterQuery && (
                <button
                  type="button"
                  className={styles.mobileFilterChip}
                  onClick={() => {
                    setQueryInput("");
                    navigate({ q: "" });
                  }}
                >
                  <span>关键词：{filterQuery}</span>
                  <X size={12} strokeWidth={1.75} aria-hidden={true} />
                </button>
              )}
              {filterType && (
                <button
                  type="button"
                  className={styles.mobileFilterChip}
                  onClick={() => navigate({ type: "" })}
                >
                  <span>{QUESTION_TYPE_LABELS[filterType as QType]}</span>
                  <X size={12} strokeWidth={1.75} aria-hidden={true} />
                </button>
              )}
              {filterDifficulty && (
                <button
                  type="button"
                  className={styles.mobileFilterChip}
                  onClick={() => navigate({ difficulty: "" })}
                >
                  <span>{DIFFICULTY_LABELS[filterDifficulty as Diff]}</span>
                  <X size={12} strokeWidth={1.75} aria-hidden={true} />
                </button>
              )}
              {filterUnit && (
                <button
                  type="button"
                  className={styles.mobileFilterChip}
                  onClick={() => navigate({ unit: "" })}
                >
                  <span>{filterUnit === "__EMPTY__" ? "未标注单元" : filterUnit}</span>
                  <X size={12} strokeWidth={1.75} aria-hidden={true} />
                </button>
              )}
              {filterKnowledgePoint && (
                <button
                  type="button"
                  className={styles.mobileFilterChip}
                  onClick={() => navigate({ knowledgePoint: "" })}
                >
                  <span>
                    {filterKnowledgePoint === "__EMPTY__" ? "未标注知识点" : filterKnowledgePoint}
                  </span>
                  <X size={12} strokeWidth={1.75} aria-hidden={true} />
                </button>
              )}
            </div>
          )}
        </header>

        {isDesktop ? (
          mainColumnsContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="题目列表滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainColumnsContent}
          </ScrollArea>
        )}
      </div>

      {/* 底部批量操作条 */}
      <AnimatePresence>
        {hasBatchBar && (
          <m.div
            key="batch-action-bar"
            className={styles.batchBar}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              reduced
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    opacity: 0,
                    y: 12,
                    transition: {
                      duration: motionTokens.duration.exit,
                      ease: [...motionTokens.ease.exit],
                    },
                  }
            }
            transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
          >
            <span className={styles.batchCount}>已选 {selectedIds.length} 题</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setBatchUnitMode("keep");
                setBatchUnitValue("");
                setBatchKpMode("keep");
                setBatchKpValue("");
                setBatchDifficulty("__KEEP__");
                setBatchMetaOpen(true);
              }}
            >
              <Tags size={14} strokeWidth={1.75} aria-hidden={true} />
              <span>批量改维度</span>
            </Button>
            <ConfirmMorph
              label="批量删除"
              icon={<Trash2 size={14} strokeWidth={1.75} aria-hidden={true} />}
              prompt={`删除所选 ${selectedIds.length} 题？`}
              confirmLabel="确认删除"
              cancelLabel="取消"
              pendingLabel="删除中"
              doneLabel="已删除"
              errorLabel="删除失败"
              retryLabel="重试"
              tone="danger"
              confirmMode="press"
              onConfirm={confirmBatchDelete}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setRawSelectedIds([]);
                setBatchMode(false);
              }}
            >
              取消
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      {/* 移动端中上部搜索浮层 */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <m.div
            key="mobile-question-search"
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
            <form
              className={styles.mobileSearchCard}
              onSubmit={(e) => {
                e.preventDefault();
                setMobileSearchOpen(false);
                navigate({ q: queryInput.trim() });
              }}
            >
              <SearchField
                ref={mobileSearchRef}
                label="搜索题干、单元或知识点"
                placeholder="输入关键词后按搜索"
                value={queryInput}
                onValueChange={setQueryInput}
              />
              <div className={styles.mobileSearchActions}>
                {filterQuery && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setQueryInput("");
                      setMobileSearchOpen(false);
                      navigate({ q: "" });
                    }}
                  >
                    清空搜索
                  </Button>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setMobileSearchOpen(false)}
                >
                  取消
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  搜索
                </Button>
              </div>
            </form>
          </m.div>
        )}
      </AnimatePresence>

      {/* 移动端右下角 FloatingButtonGroup（批量条出现时自动让位隐藏） */}
      {!isDesktop && !hasBatchBar && (
        <div
          className={styles.floatingRail}
          onPointerEnter={() => setRailHovering(true)}
          onPointerLeave={() => setRailHovering(false)}
          onFocus={() => setRailActivityTick((t) => t + 1)}
        >
          <AnimatePresence>
            {showBackToTop && !mobileNavOpen && !mobileSearchOpen && (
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
                {hasActiveFilters && <span className={styles.collapsedDot} aria-hidden="true" />}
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
                  label="题目快捷操作栏"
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
      )}

      {/* 移动端：筛选与工具 BottomSheet */}
      <BottomSheet
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
        title="筛选与题目工具"
        detents={[0.68, 0.94]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStack}>
          <div className={styles.sheetGroup}>
            <div className={styles.expandSwitchWrap}>
              <span id="mobile-expand-all-label" className={styles.expandSwitchLabel}>
                展开全部选项与解析
              </span>
              <Switch
                aria-labelledby="mobile-expand-all-label"
                checked={expandAll}
                onCheckedChange={setExpandAll}
              />
            </div>
          </div>

          {bank.canWrite && (
            <div className={styles.sheetGroup}>
              <p className={styles.sheetGroupTitle}>题目管理</p>
              <div className={styles.sheetActionGrid}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileFilterOpen(false);
                    setBatchMode((prev) => {
                      if (prev) setRawSelectedIds([]);
                      return !prev;
                    });
                  }}
                >
                  <ListChecks size={14} strokeWidth={1.75} aria-hidden={true} />
                  <span>{batchMode ? "退出批量" : "批量选择"}</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setMobileFilterOpen(false);
                    setImportOpen(true);
                  }}
                >
                  <FileUp size={14} strokeWidth={1.75} aria-hidden={true} />
                  <span>批量导入</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void downloadTemplate()}
                >
                  <Download size={14} strokeWidth={1.75} aria-hidden={true} />
                  <span>下载模板</span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setMobileFilterOpen(false);
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
                  <span>新建题目</span>
                </Button>
              </div>
            </div>
          )}

          {!bank.isOwner && (
            <div className={styles.sheetGroup}>
              <p className={styles.sheetGroupTitle}>共享题库</p>
              <ActionSwap
                size="sm"
                failureLabel="请重试"
                states={[
                  {
                    id: "idle",
                    label: "添加可编辑副本",
                    icon: <Copy size={16} strokeWidth={1.75} />,
                    tone: "neutral",
                  },
                  {
                    id: "copied",
                    label: "已添加",
                    icon: <Check size={16} strokeWidth={1.75} />,
                    tone: "success",
                    pendingLabel: "复制中",
                    holdFor: 2000,
                  },
                ]}
                onAction={(next) => (next.id === "copied" ? copyToMine() : undefined)}
              />
            </div>
          )}

          <div className={styles.sheetGroup}>
            <Select
              label="知识点筛选"
              value={filterKnowledgePoint || "__ALL__"}
              onValueChange={(v) => {
                setMobileFilterOpen(false);
                navigate({ knowledgePoint: v === "__ALL__" ? "" : v });
              }}
              options={kpOptions}
            />
          </div>

          {facetControls("sheet", () => setMobileFilterOpen(false))}
        </div>
      </BottomSheet>

      {/* 课程章节管理：桌面右侧 Drawer / 移动端 BottomSheet */}
      {isDesktop ? (
        <Drawer open={chapterOpen} onOpenChange={setChapterOpen}>
          <DrawerContent
            side="right"
            title={subjectOption ? `${subjectOption.name} · 课程章节` : "课程章节"}
            description="拖拽排序、点击名称原地重命名，或按需合并章节"
          >
            {subjectOption && (
              <ChapterPanel
                key={subjectOption.id}
                subject={subjectOption}
                variant="plain"
                onChanged={() => router.refresh()}
              />
            )}
          </DrawerContent>
        </Drawer>
      ) : (
        <BottomSheet
          open={chapterOpen && subjectOption !== null}
          onOpenChange={setChapterOpen}
          title={subjectOption ? `${subjectOption.name} · 课程章节` : "课程章节"}
          detents={[0.68, 0.94]}
          closeLabel="关闭"
        >
          {subjectOption && (
            <ChapterPanel
              key={subjectOption.id}
              subject={subjectOption}
              variant="plain"
              onChanged={() => router.refresh()}
            />
          )}
        </BottomSheet>
      )}

      {/* 新建 / 编辑题目：桌面右侧 Drawer / 移动端 BottomSheet */}
      {isDesktop ? (
        <Drawer open={formOpen} onOpenChange={setFormOpen}>
          <DrawerContent
            side="right"
            title={editing ? "编辑题目" : "新建题目"}
            description="支持单选、多选、判断与多空同义答案填空题。"
          >
            {questionFormBody}
          </DrawerContent>
        </Drawer>
      ) : (
        <BottomSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          title={editing ? "编辑题目" : "新建题目"}
          detents={[0.88, 0.95]}
          closeLabel="关闭"
        >
          {questionFormBody}
        </BottomSheet>
      )}

      {/* 批量导入 Excel：桌面 Dialog / 移动端 BottomSheet */}
      {isDesktop ? (
        <Dialog
          open={importOpen}
          onOpenChange={(next) => {
            if (!next && importBusy) return;
            setImportOpen(next);
          }}
        >
          <DialogContent
            className={styles.importDialogContent}
            title="批量导入题目"
            description="上传 .xlsx 表格自动预检去重，并支持同步新建课程章节。"
            onEscapeKeyDown={(e) => {
              if (importBusy) e.preventDefault();
            }}
            onPointerDownOutside={(e) => {
              if (importBusy) e.preventDefault();
            }}
          >
            {importBody}
          </DialogContent>
        </Dialog>
      ) : (
        <BottomSheet
          open={importOpen}
          onOpenChange={(next) => {
            if (!next && importBusy) return;
            setImportOpen(next);
          }}
          title="批量导入题目"
          detents={[0.88, 0.96]}
          closeLabel="关闭"
        >
          {importBody}
        </BottomSheet>
      )}

      {/* 批量修改维度：桌面 Dialog / 移动端 BottomSheet */}
      {isDesktop ? (
        <Dialog open={batchMetaOpen} onOpenChange={setBatchMetaOpen}>
          <DialogContent
            title={`批量修改维度（${selectedIds.length} 题）`}
            description="设置章节、知识点或题目难度，未选中的项将保持原样。"
          >
            {batchMetaBody}
          </DialogContent>
        </Dialog>
      ) : (
        <BottomSheet
          open={batchMetaOpen}
          onOpenChange={setBatchMetaOpen}
          title={`批量修改维度（${selectedIds.length} 题）`}
          detents={[0.72, 0.92]}
          closeLabel="关闭"
        >
          {batchMetaBody}
        </BottomSheet>
      )}

      {/* 共享设置弹窗 */}
      {shareDialogMounted && (
        <ResourceShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          resourceKind="bank"
          resourceId={bank.id}
          resourceName={bank.name}
          onChanged={({ left }) => {
            if (left) {
              router.push(teacherRoutes.banks());
            } else {
              router.refresh();
            }
          }}
        />
      )}

      {/* 单题删除确认 Dialog（内置 Arc ConfirmMorph） */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent
          title="删除题目"
          description="删除后不可恢复；已组卷的试卷和考试快照不受影响。"
        >
          {deleteTarget && (
            <div className={styles.deleteDialogActions}>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  关闭
                </Button>
              </DialogClose>
              <ConfirmMorph
                label="删除题目"
                icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />}
                prompt="确认不可恢复删除？"
                confirmLabel="确认删除"
                cancelLabel="取消"
                pendingLabel="删除中"
                doneLabel="已删除"
                errorLabel="删除失败"
                retryLabel="重试"
                tone="danger"
                confirmMode="press"
                onConfirm={() => executeDeleteQuestion(deleteTarget)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TeacherShell>
  );
}
