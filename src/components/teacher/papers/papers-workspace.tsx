"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  FileSpreadsheet,
  FolderOpen,
  Info,
  Plus,
  Search,
  Send,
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
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { buildDisplaySubjects } from "@/lib/subject-display";
import type { PaperPayload, PaperSummary } from "./types";
import styles from "./papers-workspace.module.css";

const PAGE_SIZE = 10;
const RAIL_IDLE_MS = 5000;

export function PapersWorkspace({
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
  initialData: PaperPayload;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [data, setData] = useState<PaperPayload>(initialData);
  const [scope, setScope] = useState<"mine" | "shared">("mine");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "count">("updated");
  const [page, setPage] = useState(1);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [shareTarget, setShareTarget] = useState<PaperSummary | null>(null);
  const shareDialogMounted = useLazyMount(shareTarget !== null);
  const [deleteTarget, setDeleteTarget] = useState<PaperSummary | null>(null);

  const desktopSearchRef = useRef<HTMLInputElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileSearchHostRef = useRef<HTMLDivElement>(null);
  const searchExpandedStartedRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileFilterOpen ||
    mobileSearchOpen ||
    shareTarget !== null ||
    deleteTarget !== null;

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

  async function reloadData() {
    try {
      const res = await fetch("/api/papers", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setData(json.data);
      }
    } catch {
      router.refresh();
    }
  }

  const minePool = useMemo(
    () => [...data.ownPapers, ...data.savedPapers],
    [data.ownPapers, data.savedPapers],
  );
  const activePool = scope === "mine" ? minePool : data.sharedPapers;

  const searchItems = useMemo<ExpandingSearchItem[]>(() => {
    const mineItems = minePool.map((p) => ({
      id: String(p.id),
      title: p.name,
      group: "我的试卷",
      meta: `${p.questionCount} 题 · ${p.totalScore} 分 · ${p.subject ?? "未归类"}`,
      icon: p.isPinned ? (
        <Star size={16} strokeWidth={1.75} fill="currentColor" aria-hidden={true} />
      ) : (
        <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden={true} />
      ),
      keywords: [p.subject ?? "", p.ownerName, p.description ?? ""].filter(Boolean),
    }));
    const sharedOnly = data.sharedPapers
      .filter((s) => !minePool.some((m) => m.id === s.id))
      .map((p) => ({
        id: String(p.id),
        title: p.name,
        group: "共享试卷",
        meta: `${p.questionCount} 题 · ${p.totalScore} 分 · ${p.ownerName}`,
        icon: <FileSpreadsheet size={16} strokeWidth={1.75} aria-hidden={true} />,
        keywords: [p.subject ?? "", p.ownerName, p.description ?? ""].filter(Boolean),
      }));
    return [...mineItems, ...sharedOnly];
  }, [minePool, data.sharedPapers]);

  const searchSuggestions = useMemo<ExpandingSearchItem[]>(() => {
    return minePool
      .filter((p) => p.isPinned)
      .slice(0, 4)
      .map((p) => ({
        id: String(p.id),
        title: p.name,
        meta: `${p.questionCount} 题 · ${p.totalScore} 分 · ${p.subject ?? "未归类"}`,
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
    for (const p of activePool) {
      if (scope === "mine" && favoriteOnly && !p.isPinned) continue;
      if (terms.length > 0) {
        const hay = `${p.name} ${p.subject ?? ""} ${p.ownerName}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) continue;
      }
      total += 1;
      if (p.subjectId != null) {
        const key = String(p.subjectId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }
    return { counts, total, uncategorized };
  }, [activePool, scope, favoriteOnly, terms]);

  const filtered = useMemo(() => {
    const list = activePool.filter((p) => {
      if (scope === "mine" && favoriteOnly && !p.isPinned) return false;
      if (terms.length > 0) {
        const hay = `${p.name} ${p.subject ?? ""} ${p.ownerName}`.toLowerCase();
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      if (subjectFilter === "none") return p.subjectId === null;
      if (subjectFilter !== "all") return String(p.subjectId ?? "") === subjectFilter;
      return true;
    });

    return list.sort((a, b) => {
      if (scope === "mine" && a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === "name") return a.name.localeCompare(b.name, "zh-CN");
      if (sortBy === "count") return b.questionCount - a.questionCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [activePool, scope, favoriteOnly, terms, subjectFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const favoriteCount = useMemo(() => minePool.filter((p) => p.isPinned).length, [minePool]);

  const visibleSubjects = useMemo(() => {
    const active = data.subjects.filter((sub) => {
      const count = subjectCounts.counts.get(String(sub.id)) ?? 0;
      return count > 0 || subjectFilter === String(sub.id);
    });
    return buildDisplaySubjects(active);
  }, [data.subjects, subjectCounts.counts, subjectFilter]);

  const selectedSubject = useMemo(() => {
    const parsed = Number(subjectFilter);
    if (!Number.isInteger(parsed) || parsed <= 0) return null;
    return (
      visibleSubjects.find((s) => s.id === parsed) ??
      data.subjects.find((s) => s.id === parsed) ??
      null
    );
  }, [subjectFilter, visibleSubjects, data.subjects]);

  function selectSubject(next: string) {
    setSubjectFilter(next);
    setPage(1);
  }

  async function toggleFavorite(p: PaperSummary) {
    try {
      const res = await fetch(`/api/papers/${p.id}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !p.isPinned }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast({
        type: "success",
        title: !p.isPinned ? `已收藏「${p.name}」` : `已取消收藏「${p.name}」`,
      });
      await reloadData();
    } catch (err) {
      toast({
        type: "error",
        title: err instanceof Error ? err.message : "收藏操作失败",
      });
    }
  }

  async function toggleSave(p: PaperSummary) {
    const res = await fetch(`/api/papers/${p.id}/save`, {
      method: p.isSaved ? "DELETE" : "POST",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "操作失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({
      type: "success",
      title: p.isSaved ? "已取消收藏引用" : "已收藏引用至「我的试卷」",
    });
    await reloadData();
  }

  async function copyPaper(p: PaperSummary, switchToMine: boolean) {
    const res = await fetch(`/api/papers/${p.id}/copy`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "复制失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({
      type: "success",
      title: `已生成私有副本「${json.data.name ?? p.name}」`,
      description: "已保留全部题目快照与分值设置，可随时发布或修改。",
      action: switchToMine
        ? undefined
        : {
            label: "前往我的试卷",
            onClick: () => {
              setScope("mine");
              selectSubject("all");
            },
          },
    });
    if (switchToMine) {
      setScope("mine");
      selectSubject("all");
    }
    await reloadData();
  }

  async function executeDeletePaper(target: PaperSummary) {
    const res = await fetch(`/api/papers/${target.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "删除失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    setDeleteTarget(null);
    toast({ type: "success", title: `已删除试卷「${target.name}」` });
    await reloadData();
  }

  const hasActiveFilters = query.trim() !== "" || subjectFilter !== "all" || favoriteOnly;
  const hasFacetIndicator = subjectFilter !== "all" || favoriteOnly;

  const scopeOptions = [
    { value: "mine", label: "我的", accessory: minePool.length },
    { value: "shared", label: "共享", accessory: data.sharedPapers.length },
  ];

  const facetControls = (groupKey: string, onAfterPick?: () => void) => (
    <>
      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>试卷范围</p>
        <SegmentedControl
          label="试卷范围"
          fullWidth
          className={styles.scopeSegmented}
          value={scope}
          onValueChange={(next) => {
            const v = next as "mine" | "shared";
            setScope(v);
            if (v === "shared") setFavoriteOnly(false);
            selectSubject("all");
            onAfterPick?.();
          }}
          options={scopeOptions}
        />
      </div>

      {scope === "mine" && (
        <div className={styles.facetSection}>
          <div className={styles.pinSwitchRow}>
            <span id={`fav-switch-${groupKey}`} className={styles.pinSwitchLabel}>
              仅看已收藏（{favoriteCount}）
            </span>
            <Switch
              aria-labelledby={`fav-switch-${groupKey}`}
              checked={favoriteOnly}
              onCheckedChange={(checked) => {
                setFavoriteOnly(checked);
                setPage(1);
                onAfterPick?.();
              }}
            />
          </div>
        </div>
      )}

      <div className={styles.facetSection}>
        <p className={styles.facetHeading}>科目课程</p>
        <LayoutGroup id={`paper-subject-filter-${groupKey}`}>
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
                  layoutId={`paper-subject-pill-${groupKey}`}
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
                      layoutId={`paper-subject-pill-${groupKey}`}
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
                    layoutId={`paper-subject-pill-${groupKey}`}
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
    { type: "separator", id: "sep-1" },
    {
      id: "search",
      label: "搜索试卷",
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
      label: "新建试卷",
      icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        router.push(teacherRoutes.newPaper());
      },
    },
  ];

  const mainColumnsContent = (
    <div className={styles.columns}>
      <aside className={styles.facetAside} aria-label="试卷筛选">
        {facetControls("desktop")}
      </aside>

      <div className={styles.listColumn}>
        {pageItems.length === 0 ? (
          <div className={styles.listCard}>
            <EmptyState
              icon={<FolderOpen size={20} strokeWidth={1.75} aria-hidden={true} />}
              title="当前条件下暂无试卷"
              description={
                hasActiveFilters
                  ? "调整左侧科目或清空搜索词后再试。"
                  : "新建标准试卷并沉淀抽题规则，支持一卷多发。"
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
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => router.push(teacherRoutes.newPaper())}
                  >
                    新建试卷
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className={styles.listCard} role="list" aria-label="试卷列表">
            {pageItems.map((p) => {
              const showSubjectInRow = !selectedSubject && p.subject;
              const visibilityText = formatShareSummaryText({
                origin: p.origin,
                accessRole: p.accessRole,
                ownerName: p.ownerName,
                departmentShareNames: p.departmentShareNames,
                memberCount: p.membersPreview.length,
              });
              const avatarMembers =
                p.membersPreview.length > 0
                  ? buildCollaboratorAvatars(
                      { name: p.ownerName, departmentName: p.ownerDepartmentName },
                      p.membersPreview,
                    )
                  : [];

              return (
                <div key={`${p.origin}-${p.id}`} className={styles.paperRow} role="listitem">
                  <Link href={teacherRoutes.paperDetail(p.id)} prefetch={false} className={styles.paperMain}>
                    <div className={styles.paperTitleLine}>
                      {p.isPinned && scope === "mine" && (
                        <Star
                          size={16}
                          strokeWidth={1.75}
                          fill="currentColor"
                          className={styles.favoriteMark}
                          aria-hidden={true}
                        />
                      )}
                      <span className={styles.paperTitle}>{p.name}</span>
                    </div>

                    <div className={styles.paperMetaLine}>
                      <span>
                        <span className={styles.metaNum}>{p.questionCount}</span> 题
                      </span>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        总分 <span className={styles.metaNum}>{p.totalScore}</span> 分
                      </span>
                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>
                        已发 <span className={styles.metaNum}>{p.publishedCount}</span> 场
                      </span>

                      {showSubjectInRow && (
                        <>
                          <span className={styles.metaDot} aria-hidden="true">
                            ·
                          </span>
                          <span className={styles.metaSubject}>
                            <span
                              className={styles.subjectDot}
                              style={{ backgroundColor: p.subjectColor ?? "var(--accent)" }}
                              aria-hidden="true"
                            />
                            <span>{p.subject}</span>
                          </span>
                        </>
                      )}

                      <span className={styles.metaDot} aria-hidden="true">
                        ·
                      </span>
                      <span>{visibilityText}</span>
                    </div>

                    {p.description && <p className={styles.paperDesc}>{p.description}</p>}
                  </Link>

                  <div className={styles.paperActions}>
                    {avatarMembers.length > 0 && (
                      <button
                        type="button"
                        className={styles.collabAvatarBtn}
                        onClick={() => setShareTarget(p)}
                        aria-label={`查看或管理「${p.name}」协作成员`}
                        title="查看或管理共享设置"
                      >
                        <AvatarGroup
                          members={avatarMembers}
                          max={3}
                          size="sm"
                          label={`${p.name} 协作成员`}
                        />
                      </button>
                    )}
                    {scope === "mine" ? (
                      p.origin === "own" ? (
                        <ButtonGroup
                          size="sm"
                          collapseLabels={!isDesktop}
                          label={`${p.name} 操作`}
                          items={[
                            {
                              id: "favorite",
                              label: p.isPinned ? "已收藏" : "收藏",
                              reserve: ["收藏", "已收藏"],
                              icon: (
                                <Star
                                  size={14}
                                  strokeWidth={1.75}
                                  fill={p.isPinned ? "currentColor" : "none"}
                                />
                              ),
                              onSelect: () => void toggleFavorite(p),
                            },
                            {
                              id: "publish",
                              label: "发布考试",
                              icon: <Send size={14} strokeWidth={1.75} />,
                              href: teacherRoutes.publishExam(p.id),
                            },
                          ]}
                          menu={{
                            label: "更多操作",
                            items: [
                              {
                                id: "share",
                                label: "共享设置",
                                icon: <Share2 size={14} strokeWidth={1.75} />,
                                onSelect: () => setShareTarget(p),
                              },
                              {
                                id: "copy",
                                label: "复制为新副本",
                                icon: <Copy size={14} strokeWidth={1.75} />,
                                onSelect: () => void copyPaper(p, true),
                              },
                              {
                                id: "delete",
                                label: "删除试卷",
                                icon: <Trash2 size={14} strokeWidth={1.75} />,
                                destructive: true,
                                onSelect: () => setDeleteTarget(p),
                              },
                            ],
                          }}
                        />
                      ) : (
                        <ButtonGroup
                          size="sm"
                          collapseLabels={!isDesktop}
                          label={`${p.name} 操作`}
                          items={[
                            {
                              id: "favorite",
                              label: p.isPinned ? "已收藏" : "收藏",
                              reserve: ["收藏", "已收藏"],
                              icon: (
                                <Star
                                  size={14}
                                  strokeWidth={1.75}
                                  fill={p.isPinned ? "currentColor" : "none"}
                                />
                              ),
                              onSelect: () => void toggleFavorite(p),
                            },
                            {
                              id: "publish",
                              label: "发布考试",
                              icon: <Send size={14} strokeWidth={1.75} />,
                              href: teacherRoutes.publishExam(p.id),
                            },
                          ]}
                          menu={{
                            label: "更多操作",
                            items: [
                              {
                                id: "share",
                                label: p.canWrite ? "共享设置" : "查看共享",
                                icon: <Share2 size={14} strokeWidth={1.75} />,
                                onSelect: () => setShareTarget(p),
                              },
                              {
                                id: "copy",
                                label: "复制为新副本",
                                icon: <Copy size={14} strokeWidth={1.75} />,
                                onSelect: () => void copyPaper(p, true),
                              },
                              {
                                id: "unsave",
                                label: "取消收藏引用",
                                icon: <Bookmark size={14} strokeWidth={1.75} />,
                                destructive: true,
                                onSelect: () => void toggleSave(p),
                              },
                            ],
                          }}
                        />
                      )
                    ) : (
                      <>
                        <Link
                          href={teacherRoutes.publishExam(p.id)}
                          prefetch={false}
                          className={styles.quietPublishLink}
                        >
                          <Send size={14} strokeWidth={1.75} aria-hidden={true} />
                          <span>发布考试</span>
                        </Link>

                        <ActionSwap
                          size="sm"
                          value={p.isSaved ? "saved" : "unsaved"}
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
                          onAction={() => toggleSave(p)}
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
                            next.id === "copied" ? copyPaper(p, false) : undefined
                          }
                        />

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`「${p.name}」共享设置`}
                          onClick={() => setShareTarget(p)}
                        >
                          <Share2 size={14} strokeWidth={1.75} aria-hidden={true} />
                        </Button>

                        <Tooltip
                          side="top"
                          content="收藏：加入「我的试卷」引用；添加副本：复制为个人独立试卷。"
                        >
                          <button
                            type="button"
                            className={styles.helpIconBtn}
                            aria-label="共享试卷操作说明"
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
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 份试卷
            </span>
            <Pagination
              page={safePage}
              pageCount={totalPages}
              onPageChange={setPage}
              label="试卷分页"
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
      activeNav="papers"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.titleRow}>
            <div className={styles.titleLeft}>
              <h1 className={styles.pageTitle}>试卷管理</h1>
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
                label="搜索试卷"
                placeholder="搜索试卷、科目或教师（/）"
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

            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => router.push(teacherRoutes.newPaper())}
            >
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>新建试卷</span>
            </Button>
          </div>

          <div className={styles.mobileScopeRow}>
            <SegmentedControl
              label="试卷范围"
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

        {isDesktop ? (
          mainColumnsContent
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="试卷列表滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainColumnsContent}
          </ScrollArea>
        )}
      </div>

      {/* 移动端中上部 ExpandingSearch 覆盖条 */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <m.div
            key="mobile-paper-search-overlay"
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
                label="搜索试卷"
                placeholder="输入试卷名、科目或教师"
                anchor="center"
                expandedWidth={420}
                maxResults={6}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="已收藏试卷"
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
                  router.push(teacherRoutes.paperDetail(item.id));
                }}
              />
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* 移动端右下角悬浮控制区 */}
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
                label="试卷快捷操作栏"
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
        title="筛选试卷"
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

      {/* 共享设置弹窗 */}
      {shareDialogMounted && (
        <ResourceShareDialog
          open={shareTarget !== null}
          onOpenChange={(open) => {
            if (!open) setShareTarget(null);
          }}
          resourceKind="paper"
          resourceId={shareTarget?.id ?? null}
          resourceName={shareTarget?.name ?? ""}
          onChanged={() => void reloadData()}
        />
      )}

      {/* 删除试卷确认 Dialog */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent
          title={deleteTarget ? `删除试卷「${deleteTarget.name}」？` : "删除试卷"}
          description="已基于该试卷发布的考试及其题目快照完全不受影响。"
        >
          {deleteTarget && (
            <div className={styles.deleteDialogActions}>
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  关闭
                </Button>
              </DialogClose>
              <ConfirmMorph
                label="删除试卷"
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
                onConfirm={() => executeDeletePaper(deleteTarget)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TeacherShell>
  );
}
