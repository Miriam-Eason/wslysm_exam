"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  BookMarked,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Eye,
  FolderOpen,
  Info,
  Pencil,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, useReducedMotion } from "motion/react";
import { m, useLazyMount } from "@/components/motion";
import { ActionSwap } from "@/components/arc/action-swap/action-swap";
import { AvatarGroup } from "@/components/arc/avatar-group/avatar-group";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogClose, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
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
import { Switch } from "@/components/arc/switch/switch";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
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
import { buildDisplaySubjects } from "@/lib/subject-display";
import { BankFormContent } from "./bank-form-content";
import { ChapterPanel } from "./chapter-panel";
import type { BankPayload, BankSummary, SubjectOption } from "./types";
import styles from "./banks-workspace.module.css";

const PAGE_SIZE = 10;
const RAIL_IDLE_MS = 5000;

export function BanksWorkspace({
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
  initialData: BankPayload;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast, dismiss } = useToastStack();
  const isWideDesktop = useMediaMatch("(min-width: 1181px)", true);
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [data, setData] = useState<BankPayload>(initialData);
  const [scope, setScope] = useState<"mine" | "shared">("mine");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "count">("updated");
  const [page, setPage] = useState(1);

  // 桌面章节右侧栏与移动端浮层开关
  const [chapterCollapsed, setChapterCollapsed] = useState(false);
  const [chapterDrawerOpen, setChapterDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileChaptersOpen, setMobileChaptersOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // 移动端 ScrollArea 滚动监听与右下悬浮控制
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // 新建 / 编辑 / 共享 / 删除状态
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BankSummary | null>(null);
  const [shareTarget, setShareTarget] = useState<BankSummary | null>(null);
  const shareDialogMounted = useLazyMount(shareTarget !== null);
  const [deleteTarget, setDeleteTarget] = useState<BankSummary | null>(null);

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileSearchHostRef = useRef<HTMLDivElement>(null);
  const searchExpandedStartedRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileFilterOpen ||
    mobileChaptersOpen ||
    mobileSearchOpen ||
    formOpen ||
    shareTarget !== null ||
    deleteTarget !== null;

  function wakeRail() {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }

  // 快捷键 `/` 聚焦搜索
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

  // 移动端 5s 无交互自动收纳为圆形图标
  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, railActivityTick]);

  // 移动端浮现 ExpandingSearch 时，自动触发其原生展开并聚焦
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

  async function reloadData() {
    try {
      const res = await fetch("/api/banks", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setData(json.data);
      }
    } catch {
      router.refresh();
    }
  }

  const minePool = useMemo(
    () => [...data.ownBanks, ...data.savedBanks],
    [data.ownBanks, data.savedBanks],
  );
  const activePool = scope === "mine" ? minePool : data.sharedBanks;

  // 组装移动端 ExpandingSearch 的全量题库索引与收藏建议
  const searchItems = useMemo<ExpandingSearchItem[]>(() => {
    const mineItems = minePool.map((b) => ({
      id: String(b.id),
      title: b.name,
      group: "我的题库",
      meta: `${b.questionCount} 题 · ${b.subject ?? "未归类"} · ${b.ownerName}`,
      icon: b.isPinned ? (
        <Star size={16} strokeWidth={1.75} fill="currentColor" aria-hidden={true} />
      ) : (
        <BookOpen size={16} strokeWidth={1.75} aria-hidden={true} />
      ),
      keywords: [b.subject ?? "", b.ownerName, b.description ?? ""].filter(Boolean),
    }));
    const sharedOnly = data.sharedBanks
      .filter((s) => !minePool.some((m) => m.id === s.id))
      .map((b) => ({
        id: String(b.id),
        title: b.name,
        group: "共享题库",
        meta: `${b.questionCount} 题 · ${b.subject ?? "未归类"} · ${b.ownerName}`,
        icon: <BookOpen size={16} strokeWidth={1.75} aria-hidden={true} />,
        keywords: [b.subject ?? "", b.ownerName, b.description ?? ""].filter(Boolean),
      }));
    return [...mineItems, ...sharedOnly];
  }, [minePool, data.sharedBanks]);

  const searchSuggestions = useMemo<ExpandingSearchItem[]>(() => {
    return minePool
      .filter((b) => b.isPinned)
      .slice(0, 4)
      .map((b) => ({
        id: String(b.id),
        title: b.name,
        meta: `${b.questionCount} 题 · ${b.subject ?? "未归类"}`,
        icon: <Star size={16} strokeWidth={1.75} fill="currentColor" aria-hidden={true} />,
      }));
  }, [minePool]);

  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    let uncategorized = 0;
    for (const b of activePool) {
      if (scope === "mine" && favoriteOnly && !b.isPinned) continue;
      if (terms.length > 0) {
        const hay = `${b.name} ${b.subject ?? ""} ${b.ownerName}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) continue;
      }
      total += 1;
      if (b.subjectId != null) {
        const key = String(b.subjectId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      } else if (b.subject) {
        counts.set(`name:${b.subject}`, (counts.get(`name:${b.subject}`) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }
    return { counts, total, uncategorized };
  }, [activePool, scope, favoriteOnly, terms]);

  const filtered = useMemo(() => {
    const list = activePool.filter((b) => {
      if (scope === "mine" && favoriteOnly && !b.isPinned) return false;
      if (terms.length > 0) {
        const hay = `${b.name} ${b.subject ?? ""} ${b.ownerName}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      if (subjectFilter === "none") return !b.subjectId && !b.subject;
      if (subjectFilter !== "all") {
        if (subjectFilter.startsWith("name:")) {
          return b.subject === subjectFilter.slice(5);
        }
        return String(b.subjectId ?? "") === subjectFilter;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (scope === "mine" && a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      if (sortBy === "name") return a.name.localeCompare(b.name, "zh-CN");
      if (sortBy === "count") return b.questionCount - a.questionCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [activePool, scope, favoriteOnly, terms, subjectFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const visibleSubjects = useMemo(() => {
    const active = data.subjects.filter((sub) => {
      const count = subjectCounts.counts.get(String(sub.id)) ?? 0;
      return count > 0 || subjectFilter === String(sub.id);
    });
    return buildDisplaySubjects(active);
  }, [data.subjects, subjectCounts.counts, subjectFilter]);

  const selectedSubject: SubjectOption | null = useMemo(() => {
    const parsed = Number(subjectFilter);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    return (
      visibleSubjects.find((s) => s.id === parsed) ??
      data.subjects.find((s) => s.id === parsed) ??
      null
    );
  }, [subjectFilter, visibleSubjects, data.subjects]);

  const canManageSelectedChapters = useMemo(() => {
    if (!selectedSubject) return false;
    if (selectedSubject.isOwnDepartment !== false) return true;
    return (
      minePool.some((b) => b.subjectId === selectedSubject.id && b.canWrite) ||
      data.sharedBanks.some((b) => b.subjectId === selectedSubject.id && b.canWrite)
    );
  }, [selectedSubject, minePool, data.sharedBanks]);

  function selectSubject(nextFilter: string) {
    setSubjectFilter(nextFilter);
    setPage(1);
    setChapterCollapsed(false);
    if (nextFilter === "all" || nextFilter === "none") {
      setChapterDrawerOpen(false);
      setMobileChaptersOpen(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(b: BankSummary) {
    setEditing(b);
    setFormOpen(true);
  }

  // 对应后端置顶接口，界面语义统一为「收藏」
  async function toggleFavorite(b: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${b.id}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !b.isPinned }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast({
        type: "success",
        title: b.isPinned ? `已取消收藏「${b.name}」` : `已收藏「${b.name}」`,
      });
      await reloadData();
    } catch (err) {
      toast({
        type: "error",
        title: "收藏操作失败",
        description: err instanceof Error ? err.message : "请重试",
      });
    }
  }

  async function toggleSave(b: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${b.id}/save`, {
        method: b.isSaved ? "DELETE" : "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast({
        type: "success",
        title: b.isSaved ? `已取消收藏「${b.name}」` : `已收藏至「我的题库」`,
      });
      await reloadData();
    } catch (err) {
      toast({
        type: "error",
        title: "收藏操作失败",
        description: err instanceof Error ? err.message : "请重试",
      });
      throw err;
    }
  }

  async function copyBank(b: BankSummary, switchToMine = false) {
    try {
      const res = await fetch(`/api/banks/${b.id}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      if (switchToMine) {
        setScope("mine");
        selectSubject("all");
      }
      toast({
        type: "success",
        title: `已添加可编辑副本「${json.data.name ?? b.name}」`,
        action: !switchToMine
          ? {
              label: "查看我的",
              onClick: (id) => {
                setScope("mine");
                selectSubject("all");
                dismiss(id);
              },
            }
          : undefined,
      });
      await reloadData();
    } catch (err) {
      toast({
        type: "error",
        title: "添加副本失败",
        description: err instanceof Error ? err.message : "请重试",
      });
      throw err;
    }
  }

  async function executeDeleteBank(target: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${target.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "删除失败");
      }
      setDeleteTarget(null);
      toast({
        type: "success",
        title: `已删除题库「${target.name}」`,
      });
      await reloadData();
    } catch (err) {
      toast({
        type: "error",
        title: "删除题库失败",
        description: err instanceof Error ? err.message : "请重试",
      });
      throw err;
    }
  }

  const hasActiveFilters =
    Boolean(query.trim()) || subjectFilter !== "all" || (scope === "mine" && favoriteOnly);

  const hasFacetIndicator = subjectFilter !== "all" || (scope === "mine" && favoriteOnly);

  const scopeOptions = [
    { value: "mine", label: `我的 ${minePool.length}` },
    { value: "shared", label: `共享 ${data.sharedBanks.length}` },
  ];

  const facetControls = (groupKey: string, onAfterPick?: () => void) => (
    <>
      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>资源范围</p>
        <SegmentedControl
          label="资源范围"
          fullWidth
          className={styles.scopeSegmented}
          value={scope}
          onValueChange={(next) => {
            const v = next as "mine" | "shared";
            setScope(v);
            if (v === "shared") setFavoriteOnly(false);
            selectSubject("all");
          }}
          options={scopeOptions}
        />
      </div>

      {scope === "mine" && (
        <div className={styles.facetSection}>
          <div className={styles.pinSwitchRow}>
            <span id={`favorite-only-${groupKey}`} className={styles.pinSwitchLabel}>
              仅看已收藏
            </span>
            <Switch
              aria-labelledby={`favorite-only-${groupKey}`}
              checked={favoriteOnly}
              onCheckedChange={(checked) => {
                setFavoriteOnly(checked);
                setPage(1);
              }}
            />
          </div>
        </div>
      )}

      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>科目课程</p>
        <LayoutGroup id={`subject-filter-${groupKey}`}>
          <div className={styles.subjectList}>
            <button
              type="button"
              className={styles.subjectBtn}
              data-selected={subjectFilter === "all" ? "true" : undefined}
              onClick={() => {
                selectSubject("all");
                onAfterPick?.();
              }}
            >
              {subjectFilter === "all" && (
                <m.span
                  layoutId={`subject-pill-${groupKey}`}
                  className={styles.subjectActivePill}
                  transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                  aria-hidden="true"
                />
              )}
              <span className={styles.subjectName}>全部科目</span>
              <span className={styles.subjectCount}>{subjectCounts.total}</span>
            </button>

            {visibleSubjects.map((sub) => {
              const count = subjectCounts.counts.get(String(sub.id)) ?? 0;
              const selected = subjectFilter === String(sub.id);
              const disabled = count === 0 && !selected;
              return (
                <button
                  key={sub.id}
                  type="button"
                  disabled={disabled}
                  className={styles.subjectBtn}
                  data-selected={selected ? "true" : undefined}
                  onClick={() => {
                    selectSubject(String(sub.id));
                    onAfterPick?.();
                  }}
                >
                  {selected && (
                    <m.span
                      layoutId={`subject-pill-${groupKey}`}
                      className={styles.subjectActivePill}
                      transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.subjectBtnLabel}>
                    <span
                      className={styles.subjectDot}
                      style={{ backgroundColor: sub.color }}
                      aria-hidden="true"
                    />
                    <span className={styles.subjectName}>{sub.name}</span>
                  </span>
                  <span className={styles.subjectCount}>{count}</span>
                </button>
              );
            })}

            {(subjectCounts.uncategorized > 0 || subjectFilter === "none") && (
              <button
                type="button"
                disabled={subjectCounts.uncategorized === 0 && subjectFilter !== "none"}
                className={styles.subjectBtn}
                data-selected={subjectFilter === "none" ? "true" : undefined}
                onClick={() => {
                  selectSubject("none");
                  onAfterPick?.();
                }}
              >
                {subjectFilter === "none" && (
                  <m.span
                    layoutId={`subject-pill-${groupKey}`}
                    className={styles.subjectActivePill}
                    transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
                    aria-hidden="true"
                  />
                )}
                <span className={styles.subjectName}>未归类</span>
                <span className={styles.subjectCount}>{subjectCounts.uncategorized}</span>
              </button>
            )}
          </div>
        </LayoutGroup>
      </div>
    </>
  );

  const showInlineChapterPanel =
    canManageSelectedChapters && selectedSubject !== null && isWideDesktop && !chapterCollapsed;

  // 移动端右下角 FloatingButtonGroup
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
      label: "筛选与科目",
      icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: hasFacetIndicator,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileFilterOpen(true);
      },
    },
    ...(canManageSelectedChapters && selectedSubject
      ? [
          {
            id: "chapters",
            label: `${selectedSubject.name} · 课程章节`,
            icon: <BookMarked size={20} strokeWidth={1.75} aria-hidden={true} />,
            pressed: mobileChaptersOpen,
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setMobileChaptersOpen(true);
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : []),
    { type: "separator", id: "sep-1" },
    {
      id: "search",
      label: "搜索题库",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileSearchOpen,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileSearchOpen(true);
      },
    },
    {
      id: "create",
      label: "新建题库",
      icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        openCreate();
      },
    },
  ];

  const mainColumnsContent = (
    <div className={styles.columns}>
      <aside className={styles.facetAside} aria-label="题库筛选">
        {facetControls("desktop")}
      </aside>

      <div className={styles.listColumn}>
        {pageItems.length === 0 ? (
          <div className={styles.listCard}>
            <EmptyState
              icon={<FolderOpen size={20} strokeWidth={1.75} aria-hidden={true} />}
              title="当前条件下暂无题库"
              description={
                hasActiveFilters
                  ? "调整左侧科目或清空搜索词后再试。"
                  : "创建个人题库后即可录入题目与组卷。"
              }
              action={
                hasActiveFilters ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setQuery("");
                      setFavoriteOnly(false);
                      selectSubject("all");
                    }}
                  >
                    清除筛选条件
                  </Button>
                ) : (
                  <Button type="button" variant="primary" onClick={openCreate}>
                    新建题库
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className={styles.listCard} role="list" aria-label="题库列表">
            {pageItems.map((b) => {
              const showSubjectInRow = !selectedSubject && b.subject;
              const visibilityText = formatShareSummaryText({
                origin: b.origin,
                accessRole: b.accessRole,
                ownerName: b.ownerName,
                departmentShareNames: b.departmentShareNames,
                memberCount: b.membersPreview.length,
              });
              const avatarMembers =
                b.membersPreview.length > 0
                  ? buildCollaboratorAvatars(
                      { name: b.ownerName, departmentName: b.ownerDepartmentName },
                      b.membersPreview,
                    )
                  : [];

              return (
                <div key={`${b.origin}-${b.id}`} className={styles.bankRow} role="listitem">
                  <Link href={teacherRoutes.bankDetail(b.id)} prefetch={false} className={styles.bankMain}>
                    <div className={styles.bankTitleLine}>
                      {b.isPinned && scope === "mine" && (
                        <Star
                          size={16}
                          strokeWidth={1.75}
                          fill="currentColor"
                          className={styles.favoriteMark}
                          aria-hidden={true}
                        />
                      )}
                      <span className={styles.bankTitle}>{b.name}</span>
                    </div>

                    <div className={styles.bankMetaLine}>
                      <span>
                        <span className={styles.metaNum}>{b.questionCount}</span> 题
                      </span>

                      {showSubjectInRow && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.metaSubject}>
                            <span
                              className={styles.subjectDot}
                              style={{ backgroundColor: b.subjectColor ?? "var(--accent)" }}
                              aria-hidden="true"
                            />
                            <span>{b.subject}</span>
                          </span>
                        </>
                      )}

                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>{visibilityText}</span>

                      {b.allowSelfPractice && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.metaStatusSuccess}>
                            <span className={styles.statusDotSuccess} aria-hidden="true" />
                            <span>自主刷题</span>
                          </span>
                        </>
                      )}
                    </div>

                    {b.description && <p className={styles.bankDesc}>{b.description}</p>}
                  </Link>

                  <div className={styles.bankActions}>
                    {avatarMembers.length > 0 && (
                      <button
                        type="button"
                        className={styles.collabAvatarBtn}
                        onClick={() => setShareTarget(b)}
                        aria-label={`查看或管理「${b.name}」协作成员`}
                        title="查看或管理共享设置"
                      >
                        <AvatarGroup
                          members={avatarMembers}
                          max={3}
                          size="sm"
                          label={`${b.name} 协作成员`}
                        />
                      </button>
                    )}
                    {scope === "mine" ? (
                      b.origin === "own" ? (
                        <ButtonGroup
                          size="sm"
                          collapseLabels={!isDesktop}
                          label={`${b.name} 操作`}
                          items={[
                            {
                              id: "favorite",
                              label: b.isPinned ? "已收藏" : "收藏",
                              reserve: ["收藏", "已收藏"],
                              icon: (
                                <Star
                                  size={14}
                                  strokeWidth={1.75}
                                  fill={b.isPinned ? "currentColor" : "none"}
                                />
                              ),
                              onSelect: () => void toggleFavorite(b),
                            },
                            {
                              id: "edit",
                              label: "编辑",
                              icon: <Pencil size={14} strokeWidth={1.75} />,
                              onSelect: () => openEdit(b),
                            },
                            {
                              id: "preview",
                              label: "预览",
                              icon: <Eye size={14} strokeWidth={1.75} />,
                              href: teacherRoutes.bankDetail(b.id),
                            },
                          ]}
                          menu={{
                            label: "更多操作",
                            items: [
                              {
                                id: "share",
                                label: "共享设置",
                                icon: <Share2 size={14} strokeWidth={1.75} />,
                                onSelect: () => setShareTarget(b),
                              },
                              {
                                id: "delete",
                                label: "删除题库",
                                icon: <Trash2 size={14} strokeWidth={1.75} />,
                                destructive: true,
                                onSelect: () => setDeleteTarget(b),
                              },
                            ],
                          }}
                        />
                      ) : (
                        <ButtonGroup
                          size="sm"
                          collapseLabels={!isDesktop}
                          label={`${b.name} 操作`}
                          items={[
                            {
                              id: "favorite",
                              label: b.isPinned ? "已收藏" : "收藏",
                              reserve: ["收藏", "已收藏"],
                              icon: (
                                <Star
                                  size={14}
                                  strokeWidth={1.75}
                                  fill={b.isPinned ? "currentColor" : "none"}
                                />
                              ),
                              onSelect: () => void toggleFavorite(b),
                            },
                            b.canWrite
                              ? {
                                  id: "edit",
                                  label: "编辑",
                                  icon: <Pencil size={14} strokeWidth={1.75} />,
                                  onSelect: () => openEdit(b),
                                }
                              : {
                                  id: "copy",
                                  label: "添加副本",
                                  icon: <Copy size={14} strokeWidth={1.75} />,
                                  onSelect: () => void copyBank(b, true),
                                },
                            {
                              id: "preview",
                              label: "预览",
                              icon: <Eye size={14} strokeWidth={1.75} />,
                              href: teacherRoutes.bankDetail(b.id),
                            },
                          ]}
                          menu={{
                            label: "更多操作",
                            items: [
                              {
                                id: "share",
                                label: b.canWrite ? "共享设置" : "查看共享",
                                icon: <Share2 size={14} strokeWidth={1.75} />,
                                onSelect: () => setShareTarget(b),
                              },
                              ...(b.canWrite
                                ? [
                                    {
                                      id: "copy",
                                      label: "添加副本",
                                      icon: <Copy size={14} strokeWidth={1.75} />,
                                      onSelect: () => void copyBank(b, true),
                                    },
                                  ]
                                : []),
                              {
                                id: "unsave",
                                label: "取消收藏引用",
                                icon: <Bookmark size={14} strokeWidth={1.75} />,
                                destructive: true,
                                onSelect: () => void toggleSave(b),
                              },
                            ],
                          }}
                        />
                      )
                    ) : (
                      <>
                        {b.canWrite && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openEdit(b)}
                          >
                            <Pencil size={14} strokeWidth={1.75} aria-hidden={true} />
                            <span>编辑</span>
                          </Button>
                        )}
                        <ActionSwap
                          size="sm"
                          value={b.isSaved ? "saved" : "unsaved"}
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
                          onAction={() => toggleSave(b)}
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
                          onAction={(next) =>
                            next.id === "copied" ? copyBank(b, false) : undefined
                          }
                        />

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`「${b.name}」共享设置`}
                          onClick={() => setShareTarget(b)}
                        >
                          <Share2 size={14} strokeWidth={1.75} aria-hidden={true} />
                        </Button>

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
                      </>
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
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 个题库
            </span>
            <Pagination
              page={safePage}
              pageCount={totalPages}
              onPageChange={setPage}
              label="题库分页"
            />
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {showInlineChapterPanel && selectedSubject && (
          <m.div
            key="chapter-col"
            className={styles.chapterColumnWrap}
            initial={reduced ? { opacity: 0 } : { width: 0, opacity: 0, x: 14 }}
            animate={{ width: 372, opacity: 1, x: 0 }}
            exit={
              reduced
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    width: 0,
                    opacity: 0,
                    x: 14,
                    transition: {
                      width: motionTokens.spring.smooth,
                      x: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.exit],
                      },
                      opacity: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.exit],
                      },
                    },
                  }
            }
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <div className={styles.chapterColumnInner}>
              <ChapterPanel
                key={selectedSubject.id}
                subject={selectedSubject}
                onChanged={() => void reloadData()}
                onClose={() => setChapterCollapsed(true)}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        {/* 统一页头：移动端锁死顶部 + 右侧 UserMenu；桌面端完整工具栏 */}
        <header className={styles.pageHeader}>
          <div className={styles.titleRow}>
            <div className={styles.titleLeft}>
              <h1 className={styles.pageTitle}>题库管理</h1>
              {selectedSubject && (
                <button
                  type="button"
                  className={styles.mobileStatusChip}
                  onClick={() => selectSubject("all")}
                  aria-label={`清除科目筛选 ${selectedSubject.name}`}
                >
                  <span
                    className={styles.subjectDot}
                    style={{ backgroundColor: selectedSubject.color }}
                    aria-hidden="true"
                  />
                  <span className={styles.mobileStatusChipText}>{selectedSubject.name}</span>
                  <X size={14} strokeWidth={1.75} aria-hidden={true} />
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
                label="搜索题库"
                placeholder="搜索题库、科目或教师（/）"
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
                onValueChange={(v) => {
                  setSortBy(v as "updated" | "name" | "count");
                  setPage(1);
                }}
                options={[
                  { value: "updated", label: "最近更新" },
                  { value: "name", label: "名称排序" },
                  { value: "count", label: "题目数排序" },
                ]}
              />
            </div>

            {canManageSelectedChapters && selectedSubject && (!isWideDesktop || chapterCollapsed) && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  if (isWideDesktop) setChapterCollapsed(false);
                  else setChapterDrawerOpen(true);
                }}
              >
                <BookMarked size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>课程章节</span>
              </Button>
            )}

            <Button type="button" variant="primary" size="md" onClick={openCreate}>
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>新建题库</span>
            </Button>
          </div>

          <div className={styles.mobileScopeRow}>
            <SegmentedControl
              label="资源范围"
              fullWidth
              className={styles.scopeSegmented}
              value={scope}
              onValueChange={(next) => {
                const v = next as "mine" | "shared";
                setScope(v);
                if (v === "shared") setFavoriteOnly(false);
                selectSubject("all");
              }}
              options={scopeOptions}
            />
          </div>
        </header>

        {/* 桌面端正常流布局；移动端交由 Arc ScrollArea 独立滚动 */}
        {isDesktop ? (
          mainColumnsContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="题库列表滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainColumnsContent}
          </ScrollArea>
        )}
      </div>

      {/* 移动端中上部浮现 ExpandingSearch 覆盖条 */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <m.div
            key="mobile-expanding-search-overlay"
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
                label="搜索题库"
                placeholder="输入题库名、科目或教师"
                anchor="center"
                expandedWidth={420}
                maxResults={6}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="已收藏题库"
                emptyHint="换个关键词或科目名称再试试。"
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
                  router.push(teacherRoutes.bankDetail(item.id));
                }}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 移动端右下角拇指热区悬浮控制区：回到顶部圆钮 + 可折叠 FloatingButtonGroup */}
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
              {hasFacetIndicator && (
                <span className={styles.collapsedDot} aria-hidden="true" />
              )}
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
                label="题库快捷操作栏"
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

      {/* 窄桌面（861–1180px）课程章节抽屉 */}
      <Drawer open={chapterDrawerOpen} onOpenChange={setChapterDrawerOpen}>
        <DrawerContent
          side="right"
          title={selectedSubject ? `${selectedSubject.name} · 课程章节` : "课程章节"}
          description="拖拽排序、点击名称原地重命名，或按需合并章节"
        >
          {selectedSubject && (
            <ChapterPanel
              key={selectedSubject.id}
              subject={selectedSubject}
              variant="plain"
              onChanged={() => void reloadData()}
            />
          )}
        </DrawerContent>
      </Drawer>

      {/* 移动端：筛选与科目 BottomSheet */}
      <BottomSheet
        open={mobileFilterOpen}
        onOpenChange={setMobileFilterOpen}
        title="筛选题库"
        detents={[0.62, 0.92]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStack}>
          {facetControls("sheet", () => setMobileFilterOpen(false))}
          <div className={styles.sheetGroup}>
            <p className={styles.sheetGroupTitle}>排序方式</p>
            <Select
              label="排序方式"
              value={sortBy}
              onValueChange={(v) => {
                setSortBy(v as "updated" | "name" | "count");
                setPage(1);
              }}
              options={[
                { value: "updated", label: "最近更新" },
                { value: "name", label: "名称排序" },
                { value: "count", label: "题目数排序" },
              ]}
            />
          </div>
        </div>
      </BottomSheet>

      {/* 移动端：课程章节 BottomSheet（仅选中可管理科目时可打开） */}
      <BottomSheet
        open={mobileChaptersOpen && canManageSelectedChapters && selectedSubject !== null}
        onOpenChange={setMobileChaptersOpen}
        title={selectedSubject ? `${selectedSubject.name} · 课程章节` : "课程章节"}
        detents={[0.68, 0.94]}
        closeLabel="关闭"
      >
        {selectedSubject && (
          <ChapterPanel
            key={selectedSubject.id}
            subject={selectedSubject}
            variant="plain"
            onChanged={() => void reloadData()}
          />
        )}
      </BottomSheet>

      {/* 桌面端 / 移动端：新建 / 编辑题库 */}
      {(() => {
        const bankFormContent = (
          <BankFormContent
            key={editing ? `edit-${editing.id}` : `new-${selectedSubject?.id ?? "none"}`}
            editing={editing}
            subjects={data.formSubjects}
            defaultSubjectId={selectedSubject?.id ?? null}
            onCancel={() => setFormOpen(false)}
            onSaved={async (msg) => {
              setFormOpen(false);
              toast({ type: "success", title: msg });
              await reloadData();
            }}
          />
        );
        return isDesktop ? (
          <Dialog open={formOpen} onOpenChange={setFormOpen}>
            <DialogContent title={editing ? "编辑题库" : "新建题库"}>
              {bankFormContent}
            </DialogContent>
          </Dialog>
        ) : (
          <BottomSheet
            open={formOpen}
            onOpenChange={setFormOpen}
            title={editing ? "编辑题库" : "新建题库"}
            detents={[0.85]}
            closeLabel="关闭"
          >
            {bankFormContent}
          </BottomSheet>
        );
      })()}

      {/* 共享设置弹窗 */}
      {shareDialogMounted && (
        <ResourceShareDialog
          open={shareTarget !== null}
          onOpenChange={(open) => {
            if (!open) setShareTarget(null);
          }}
          resourceKind="bank"
          resourceId={shareTarget?.id ?? null}
          resourceName={shareTarget?.name ?? ""}
          onChanged={() => void reloadData()}
        />
      )}

      {/* 删除题库确认 Dialog（内置 Arc ConfirmMorph） */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent
          title={deleteTarget ? `删除题库「${deleteTarget.name}」？` : "删除题库"}
          description={
            deleteTarget
              ? `库内 ${deleteTarget.questionCount} 道题目及他人收藏引用将被删除，已组卷的试卷和考试不受影响。`
              : undefined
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
                label="删除题库"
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
                onConfirm={() => executeDeleteBank(deleteTarget)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TeacherShell>
  );
}
