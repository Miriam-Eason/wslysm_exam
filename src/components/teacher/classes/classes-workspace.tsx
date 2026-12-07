"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUp,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ActionButton } from "@/components/arc/action-button/action-button";
import { Alert } from "@/components/arc/alert/alert";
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
import { Input } from "@/components/arc/input/input";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import type { MyClassSummary, SchoolClassSummary } from "./types";
import styles from "./classes-workspace.module.css";

const RAIL_IDLE_MS = 5000;

export function ClassesWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  initialMyClasses,
  initialSchoolClasses,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  initialMyClasses: MyClassSummary[];
  initialSchoolClasses: SchoolClassSummary[];
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [myClasses, setMyClasses] = useState<MyClassSummary[]>(initialMyClasses);
  const [schoolClasses, setSchoolClasses] = useState<SchoolClassSummary[]>(initialSchoolClasses);
  const [pendingJoinClass, setPendingJoinClass] = useState<SchoolClassSummary | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<MyClassSummary | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MyClassSummary | null>(null);
  const [formName, setFormName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [desktopSearchExpanded, setDesktopSearchExpanded] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const desktopSearchHostRef = useRef<HTMLDivElement>(null);
  const mobileSearchHostRef = useRef<HTMLDivElement>(null);
  const searchExpandedStartedRef = useRef(false);
  const lastScrollTopRef = useRef(0);

  const anyMobileOverlayOpen =
    mobileNavOpen ||
    mobileSearchOpen ||
    createOpen ||
    renameTarget !== null ||
    deleteTarget !== null;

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

  async function reloadClasses() {
    try {
      const [mineRes, allRes] = await Promise.all([
        fetch("/api/classes", { cache: "no-store" }),
        fetch("/api/classes?scope=all", { cache: "no-store" }),
      ]);
      const [mineJson, allJson] = await Promise.all([mineRes.json(), allRes.json()]);
      if (mineRes.ok && mineJson.ok) {
        setMyClasses(mineJson.data as MyClassSummary[]);
      }
      if (allRes.ok && allJson.ok) {
        setSchoolClasses(allJson.data as SchoolClassSummary[]);
      }
    } catch {
      router.refresh();
    }
  }

  const searchItems = useMemo<ExpandingSearchItem[]>(() => {
    const joinable = schoolClasses
      .filter((c) => !c.teaching)
      .map((c) => ({
        id: String(c.id),
        title: c.name,
        group: "可加入授课",
        meta: `${c.studentCount} 名学生 · 创建者 ${c.creatorName}`,
        icon: <Plus size={16} strokeWidth={1.75} aria-hidden={true} />,
        keywords: [c.creatorName],
      }));
    const joined = schoolClasses
      .filter((c) => c.teaching)
      .map((c) => ({
        id: String(c.id),
        title: c.name,
        group: "已在我的授课",
        meta: `${c.studentCount} 名学生 · 创建者 ${c.creatorName}`,
        icon: <Users size={16} strokeWidth={1.75} aria-hidden={true} />,
        keywords: [c.creatorName],
      }));
    return [...joinable, ...joined];
  }, [schoolClasses]);

  const searchSuggestions = useMemo<ExpandingSearchItem[]>(() => {
    return schoolClasses
      .filter((c) => !c.teaching)
      .slice(0, 6)
      .map((c) => ({
        id: String(c.id),
        title: c.name,
        meta: `${c.studentCount} 名学生 · 创建者 ${c.creatorName}`,
        icon: <Plus size={16} strokeWidth={1.75} aria-hidden={true} />,
      }));
  }, [schoolClasses]);

  function handleExpandDesktopSearch() {
    const trigger = desktopSearchHostRef.current?.querySelector<HTMLButtonElement>(
      "button[aria-label]",
    );
    if (trigger && !trigger.hidden) {
      trigger.click();
    }
  }

  function handleSelectSchoolClass(item: ExpandingSearchItem) {
    const found = schoolClasses.find((c) => String(c.id) === item.id);
    if (!found) return;
    if (found.teaching) {
      router.push(teacherRoutes.classDetail(found.id));
      return;
    }
    setPendingJoinClass(found);
  }

  async function handleJoinClass(target: SchoolClassSummary) {
    const res = await fetch(`/api/classes/${target.id}/teachers`, { method: "POST" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json?.error?.message ?? "添加授课失败");
    }
    toast({ type: "success", title: `已将「${target.name}」加入我的授课` });
    await reloadClasses();
    window.setTimeout(() => {
      setPendingJoinClass((prev) => (prev?.id === target.id ? null : prev));
    }, 650);
  }

  function openCreateDialog() {
    setFormName("");
    setFormError(null);
    setCreateOpen(true);
  }

  function openRenameDialog(cls: MyClassSummary) {
    setFormName(cls.name);
    setFormError(null);
    setRenameTarget(cls);
  }

  async function submitCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = formName.trim();
    if (!trimmed) {
      setFormError("请输入班级名称");
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      const res = await fetch("/api/classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "创建失败");
      }
      setCreateOpen(false);
      toast({ type: "success", title: `已创建班级「${json.data.name}」` });
      await reloadClasses();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "创建失败");
    } finally {
      setFormBusy(false);
    }
  }

  async function submitRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = formName.trim();
    if (!trimmed) {
      setFormError("请输入班级名称");
      return;
    }
    setFormBusy(true);
    setFormError(null);
    try {
      const res = await fetch(`/api/classes/${renameTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "重命名失败");
      }
      setRenameTarget(null);
      toast({ type: "success", title: `班级已更名为「${json.data.name}」` });
      await reloadClasses();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "重命名失败");
    } finally {
      setFormBusy(false);
    }
  }

  async function executeDeleteClass(target: MyClassSummary) {
    const res = await fetch(`/api/classes/${target.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "删除失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    toast({ type: "success", title: `已删除班级「${target.name}」` });
    setDeleteTarget(null);
    await reloadClasses();
  }

  async function handleLeaveClass(target: MyClassSummary) {
    try {
      const res = await fetch(`/api/classes/${target.id}/teachers`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "操作失败");
      }
      toast({ type: "success", title: `已将「${target.name}」移出我的授课` });
      await reloadClasses();
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "操作失败" });
    }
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
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "search",
      label: "添加授课班级",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileSearchOpen,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileSearchOpen((prev) => !prev);
      },
    },
    {
      id: "create",
      label: "新建班级",
      icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileSearchOpen(false);
        openCreateDialog();
      },
    },
  ];

  const mainContent = (
    <div className={styles.mainStack}>
      <AnimatePresence initial={false}>
        {pendingJoinClass && (
          <motion.div
            key={`join-${pendingJoinClass.id}`}
            className={styles.joinBar}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              reduced
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    opacity: 0,
                    y: -4,
                    transition: {
                      duration: motionTokens.duration.exit,
                      ease: [...motionTokens.ease.exit],
                    },
                  }
            }
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <div className={styles.joinInfo}>
              <span className={styles.joinTitle}>{pendingJoinClass.name}</span>
              <span className={styles.joinMeta}>
                {pendingJoinClass.studentCount} 名学生 · 创建者 {pendingJoinClass.creatorName}
              </span>
            </div>
            <div className={styles.joinActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPendingJoinClass(null)}
              >
                取消
              </Button>
              <ActionButton
                label="添加授课"
                pendingLabel="添加中"
                successLabel="已加入"
                resetAfterMs={2000}
                onAction={() => handleJoinClass(pendingJoinClass)}
                onActionError={(err) =>
                  toast({
                    type: "error",
                    title: err instanceof Error ? err.message : "添加授课失败",
                  })
                }
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {myClasses.length === 0 ? (
        <EmptyState
          icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="还没有授课的班级"
          description="新建一个班级，或点击「添加授课班级」搜索全校已有班级并加入授课。"
          action={
            <Button type="button" variant="primary" size="md" onClick={openCreateDialog}>
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>新建班级</span>
            </Button>
          }
        />
      ) : (
        <div className={styles.listCard}>
          {myClasses.map((cls) => (
            <div key={cls.id} className={styles.classRow}>
              <Link href={teacherRoutes.classDetail(cls.id)} prefetch={false} className={styles.classMain}>
                <span className={styles.className}>{cls.name}</span>
                <span className={styles.classMeta}>
                  <span>
                    <span className={styles.metaNum}>{cls.studentCount}</span> 名学生
                  </span>
                  <span className={styles.metaDot} aria-hidden="true">
                    ·
                  </span>
                  <span>
                    创建者 {cls.creatorName}
                    {cls.isCreator ? "（我）" : ""}
                  </span>
                </span>
              </Link>

              <div className={styles.classActions}>
                <ButtonGroup
                  size="sm"
                  label={`${cls.name}操作`}
                  items={[
                    {
                      id: "open",
                      label: "查看名单",
                      icon: <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />,
                      href: teacherRoutes.classDetail(cls.id),
                    },
                  ]}
                  menu={{
                    label: "更多操作",
                    items: [
                      ...(cls.isCreator
                        ? [
                            {
                              id: "rename",
                              label: "重命名班级",
                              icon: <Pencil size={16} strokeWidth={1.75} aria-hidden={true} />,
                              onSelect: () => openRenameDialog(cls),
                            },
                            {
                              id: "delete",
                              label: "删除班级",
                              icon: <Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />,
                              destructive: true,
                              onSelect: () => setDeleteTarget(cls),
                            },
                          ]
                        : []),
                      {
                        id: "leave",
                        label: "移出我的授课",
                        icon: <LogOut size={16} strokeWidth={1.75} aria-hidden={true} />,
                        onSelect: () => void handleLeaveClass(cls),
                      },
                    ],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="classes"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.titleRow}>
            <div className={styles.titleLeft}>
              <h1 className={styles.pageTitle}>班级管理</h1>
              <span className={styles.countSummary}>{myClasses.length} 个授课班级</span>
            </div>
            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>
          </div>

          <div className={styles.desktopToolbar}>
            <div ref={desktopSearchHostRef} className={styles.searchHost}>
              <ExpandingSearch
                label="添加授课班级"
                placeholder="搜全校班级名或创建者..."
                anchor="start"
                expandedWidth={340}
                maxResults={8}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="可加入的全校班级"
                emptyHint="未找到匹配班级，可直接点击新建班级。"
                onExpandedChange={setDesktopSearchExpanded}
                onSelect={handleSelectSchoolClass}
              />
              <button
                type="button"
                tabIndex={-1}
                aria-hidden={true}
                className={styles.searchHint}
                data-hidden={desktopSearchExpanded ? "true" : undefined}
                onClick={handleExpandDesktopSearch}
              >
                添加授课班级
              </button>
            </div>

            <Button type="button" variant="primary" size="md" onClick={openCreateDialog}>
              <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
              <span>新建班级</span>
            </Button>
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
            label="授课班级列表滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainContent}
          </ScrollArea>
        )}
      </div>

      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            key="mobile-class-search-overlay"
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
                label="添加授课班级"
                placeholder="输入全校班级名或创建者"
                anchor="center"
                expandedWidth={420}
                maxResults={8}
                items={searchItems}
                suggestions={searchSuggestions}
                suggestionsLabel="可加入的全校班级"
                emptyHint="未找到匹配班级，点击右下角新建班级。"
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
                  handleSelectSchoolClass(item);
                }}
              />
            </div>
          </motion.div>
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
            <motion.button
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
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence mode="popLayout" initial={false}>
          {railCollapsed && !mobileNavOpen ? (
            <motion.button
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
            </motion.button>
          ) : (
            <motion.div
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
                label="班级快捷操作栏"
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

      {/* 新建班级 */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="新建班级"
          description="班级名称全校唯一；如班级已存在，可通过搜索加入授课。"
        >
          <form onSubmit={submitCreate} className={styles.formStack}>
            {formError && (
              <Alert tone="danger" title="无法创建班级" onDismiss={() => setFormError(null)}>
                {formError}
              </Alert>
            )}
            <Input
              label="班级名称"
              value={formName}
              onChange={(e) => {
                setFormName(e.target.value);
                setFormError(null);
              }}
              placeholder="例如：2025级旅游管理1班"
              maxLength={50}
              required
              disabled={formBusy}
              autoFocus
            />
            <div className={styles.dialogFooter}>
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={formBusy}>
                  取消
                </Button>
              </DialogClose>
              <Button
                type="submit"
                variant="primary"
                loading={formBusy}
                disabled={formBusy || !formName.trim()}
              >
                创建班级
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 重命名班级 */}
      <Dialog open={renameTarget !== null} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent title="重命名班级">
          <form onSubmit={submitRename} className={styles.formStack}>
            {formError && (
              <Alert tone="danger" title="无法重命名" onDismiss={() => setFormError(null)}>
                {formError}
              </Alert>
            )}
            <Input
              label="班级名称"
              value={formName}
              onChange={(e) => {
                setFormName(e.target.value);
                setFormError(null);
              }}
              maxLength={50}
              required
              disabled={formBusy}
              autoFocus
            />
            <div className={styles.dialogFooter}>
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={formBusy}>
                  取消
                </Button>
              </DialogClose>
              <Button
                type="submit"
                variant="primary"
                loading={formBusy}
                disabled={formBusy || !formName.trim()}
              >
                保存名称
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除班级 */}
      <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title={deleteTarget ? `删除班级「${deleteTarget.name}」？` : "删除班级"}
          description={
            deleteTarget
              ? `将移除 ${deleteTarget.studentCount} 名学生的班级关联与授课记录，但不会删除学生身份与历史考试。`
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
                label="删除班级"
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
                onConfirm={() => executeDeleteClass(deleteTarget)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </TeacherShell>
  );
}
