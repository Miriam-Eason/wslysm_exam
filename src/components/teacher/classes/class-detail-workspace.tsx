"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUp,
  ChevronRight,
  Download,
  ListChecks,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m, useLazyMount } from "@/components/motion";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { ConfirmMorph } from "@/components/arc/confirm-morph/confirm-morph";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { InlineEdit } from "@/components/arc/inline-edit/inline-edit";
import { Pagination } from "@/components/arc/pagination/pagination";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import {
  SortableDataTable,
  type DataColumn,
} from "@/components/arc/sortable-data-table/sortable-data-table";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import type { StudentMonitorTarget } from "@/components/teacher/monitor/student-monitor-panel";
const StudentMonitorPanel = dynamic(
  () =>
    import("@/components/teacher/monitor/student-monitor-panel").then(
      (mod) => mod.StudentMonitorPanel,
    ),
  { ssr: false },
);
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/constants";
import { AddStudentContent } from "./add-student-content";
const ImportStudentsContent = dynamic(
  () =>
    import("./import-students-content").then((mod) => mod.ImportStudentsContent),
  { ssr: false },
);
import type { ClassDetailMeta, ClassStudentItem } from "./types";
import styles from "./class-detail-workspace.module.css";

const PAGE_SIZE = 20;
const RAIL_IDLE_MS = 5000;

type StudentRowRecord = ClassStudentItem & {
  seq: number;
};

export function ClassDetailWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  classMeta,
  students,
  serverNowMs,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  classMeta: ClassDetailMeta;
  students: ClassStudentItem[];
  serverNowMs: number;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [className, setClassName] = useState(classMeta.name);
  const [prevPropName, setPrevPropName] = useState(classMeta.name);
  if (classMeta.name !== prevPropName) {
    setPrevPropName(classMeta.name);
    setClassName(classMeta.name);
  }

  const [studentList, setStudentList] = useState<ClassStudentItem[]>(students);
  const [prevPropStudents, setPrevPropStudents] = useState<ClassStudentItem[]>(students);
  if (students !== prevPropStudents) {
    setPrevPropStudents(students);
    setStudentList(students);
  }

  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [activeStudent, setActiveStudent] = useState<StudentMonitorTarget | null>(null);
  const importMounted = useLazyMount(importOpen);
  const studentMonitorMounted = useLazyMount(activeStudent !== null);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  const anyMobileOverlayOpen =
    mobileNavOpen || addOpen || importOpen || activeStudent !== null;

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

  const validSelectedKeys = useMemo(() => {
    const valid = new Set(studentList.map((s) => String(s.id)));
    return selectedKeys.filter((k) => valid.has(k));
  }, [studentList, selectedKeys]);

  const filteredStudents = useMemo<StudentRowRecord[]>(() => {
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const list =
      terms.length === 0
        ? studentList
        : studentList.filter((s) => {
            const hay = `${s.studentNo} ${s.name}`.toLowerCase();
            return terms.every((t) => hay.includes(t));
          });
    return list.map((s, idx) => ({ ...s, seq: idx + 1 }));
  }, [studentList, query]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredStudents.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function handleRenameClass(nextName: string) {
    const trimmed = nextName.trim();
    const res = await fetch(`/api/classes/${classMeta.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json?.error?.message ?? "重命名失败");
    }
    setClassName(json.data.name);
    toast({ type: "success", title: `班级已更名为「${json.data.name}」` });
    router.refresh();
  }

  async function handleDeleteSelected() {
    const ids = validSelectedKeys.map((k) => Number(k)).filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) return;
    const res = await fetch("/api/students", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "删除失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    const d = json.data as { hardDeleted: number; softDeleted: number };
    const totalDeleted = d.hardDeleted + d.softDeleted;
    toast({
      type: "success",
      title: `已删除 ${totalDeleted} 名学生`,
      description:
        d.softDeleted > 0
          ? `其中 ${d.softDeleted} 名已有作答记录，已停用（软删除）以保留成绩数据`
          : undefined,
    });
    const idSet = new Set(ids);
    setStudentList((prev) => prev.filter((s) => !idSet.has(s.id)));
    setSelectedKeys([]);
    setSelectMode(false);
    router.refresh();
  }

  function openStudentMonitor(row: StudentRowRecord) {
    setActiveStudent({
      studentId: row.id,
      studentNo: row.studentNo,
      name: row.name,
    });
  }

  function handleStudentAdded({
    student,
    created,
    keepOpen,
  }: {
    student: ClassStudentItem;
    created: boolean;
    keepOpen: boolean;
  }) {
    setStudentList((prev) => {
      if (prev.some((s) => s.id === student.id)) return prev;
      return [...prev, student].sort((a, b) =>
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }),
      );
    });
    toast({
      type: "success",
      title: `已添加学生「${student.name}」`,
      description: created
        ? `新账号初始密码为 ${DEFAULT_STUDENT_PASSWORD}`
        : "已关联系统已有学号入班",
    });
    if (!keepOpen) setAddOpen(false);
    router.refresh();
  }

  const columns: DataColumn<StudentRowRecord>[] = [
    {
      key: "seq",
      label: "序号",
      sortable: false,
      numeric: false,
      width: 80,
      render: (val) => <span className={styles.studentNoCell}>{String(val)}</span>,
    },
    {
      key: "studentNo",
      label: "学号",
      sortable: true,
      render: (val) => <span className={styles.studentNoCell}>{String(val)}</span>,
    },
    {
      key: "name",
      label: "姓名",
      sortable: true,
      render: (_val, row) =>
        selectMode && classMeta.isCreator ? (
          <span>{row.name}</span>
        ) : (
          <button
            type="button"
            className={styles.studentNameBtn}
            onClick={() => openStudentMonitor(row)}
          >
            <span>{row.name}</span>
            <ChevronRight size={16} strokeWidth={1.75} className={styles.rowChevron} aria-hidden="true" />
          </button>
        ),
    },
  ];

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
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "search",
      label: "搜索学生",
      icon: <Search size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        searchRef.current?.focus();
      },
    },
    {
      id: "add",
      label: "添加学生",
      icon: <UserPlus size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setAddOpen(true);
      },
    },
    {
      id: "import",
      label: "导入学生",
      icon: <Upload size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setImportOpen(true);
      },
    },
  ];

  const mainContent = (
    <div className={styles.contentStack}>
      {studentList.length === 0 ? (
        <EmptyState
          icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="班级暂无学生"
          description="可直接手动添加单个学生，或下载模板后批量导入 Excel 名单。"
          action={
            <div className={styles.emptyActions}>
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => setAddOpen(true)}
              >
                <UserPlus size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>添加学生</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setImportOpen(true)}
              >
                <Upload size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>导入学生</span>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className={styles.toolbarRow}>
            <div className={`${styles.searchWrap} arcSrLabelField`}>
              <SearchField
                ref={searchRef}
                label="搜索学生"
                placeholder="搜学号或姓名..."
                value={query}
                onValueChange={(next) => {
                  setQuery(next);
                  setPage(1);
                }}
              />
            </div>

            {classMeta.isCreator && (
              <div className={styles.toolbarActions}>
                {selectMode ? (
                  <div className={styles.selectionBar}>
                    <span className={styles.selectionCount}>
                      {validSelectedKeys.length > 0
                        ? `已选 ${validSelectedKeys.length} 名学生`
                        : "点击行勾选要删除的学生"}
                    </span>
                    {validSelectedKeys.length > 0 && (
                      <ConfirmMorph
                        label="删除所选"
                        icon={<Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />}
                        prompt={`删除 ${validSelectedKeys.length} 名学生？`}
                        confirmLabel="确认删除"
                        cancelLabel="取消"
                        pendingLabel="删除中"
                        doneLabel="已删除"
                        errorLabel="删除失败"
                        retryLabel="重试"
                        tone="danger"
                        confirmMode="press"
                        onConfirm={handleDeleteSelected}
                      />
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSelectMode(false);
                        setSelectedKeys([]);
                      }}
                    >
                      退出多选
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSelectedKeys([]);
                      setSelectMode(true);
                    }}
                  >
                    <ListChecks size={16} strokeWidth={1.75} aria-hidden={true} />
                    <span>批量选择</span>
                  </Button>
                )}
              </div>
            )}
          </div>

          {filteredStudents.length === 0 ? (
            <EmptyState
              icon={<Search size={20} strokeWidth={1.75} aria-hidden={true} />}
              title="没有匹配的学生"
              description="换个学号或姓名关键词试试。"
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                >
                  清空搜索
                </Button>
              }
            />
          ) : (
            <>
              <SortableDataTable
                rows={pageRows}
                columns={columns}
                rowKey={(row) => String(row.id)}
                caption={`${className} 学生名单`}
                defaultSort={{ key: "studentNo", direction: "asc" }}
                selectable={classMeta.isCreator && selectMode}
                selectedKeys={validSelectedKeys}
                onSelectionChange={setSelectedKeys}
                onRowClick={!selectMode ? openStudentMonitor : undefined}
                itemName={{ one: "名学生", other: "名学生" }}
              />

              {totalPages > 1 && (
                <div className={styles.paginationRow}>
                  <span className={styles.paginationSummary}>
                    第 {safePage} / {totalPages} 页 · 共 {filteredStudents.length} 人
                  </span>
                  <Pagination
                    page={safePage}
                    pageCount={totalPages}
                    onPageChange={setPage}
                    label="学生名单分页"
                  />
                </div>
              )}
            </>
          )}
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
      activeNav="classes"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
      mobileBackHref={teacherRoutes.classes()}
      mobileBackLabel="返回班级管理"
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.breadcrumbRow}>
            <Breadcrumb
              ariaLabel="班级导航"
              items={[
                { label: "班级管理", href: teacherRoutes.classes() },
                { label: className },
              ]}
            />
            <div className={styles.mobileHeaderRight}>
              <MobileUserMenuButton />
            </div>
          </div>

          <div className={styles.headerMain}>
            <div className={styles.titleBlock}>
              {classMeta.isCreator ? (
                <div className={styles.titleEdit}>
                  <InlineEdit
                    as="h1"
                    variant="title"
                    label="班级名称"
                    value={className}
                    validate={(next) => {
                      const t = next.trim();
                      if (!t) return "班级名称不能为空";
                      if (t.length > 50) return "名称不能超过 50 个字";
                      return null;
                    }}
                    onSave={handleRenameClass}
                  />
                </div>
              ) : (
                <h1 className={styles.pageTitle}>{className}</h1>
              )}
              <span className={styles.countMeta}>共 {studentList.length} 名学生</span>
            </div>

            <div className={styles.desktopActions}>
              <ButtonGroup
                size="md"
                label="班级快捷工具"
                items={[
                  {
                    id: "monitor",
                    label: "学情监控",
                    icon: <Activity size={16} strokeWidth={1.75} aria-hidden={true} />,
                    href: teacherRoutes.monitorByClass(classMeta.id),
                  },
                  {
                    id: "import",
                    label: "导入学生",
                    icon: <Upload size={16} strokeWidth={1.75} aria-hidden={true} />,
                    onSelect: () => setImportOpen(true),
                  },
                ]}
                menu={{
                  label: "更多工具",
                  items: [
                    {
                      id: "template",
                      label: "下载导入模板",
                      icon: <Download size={16} strokeWidth={1.75} aria-hidden={true} />,
                      href: "/api/students/template",
                    },
                  ],
                }}
              />
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => setAddOpen(true)}
              >
                <UserPlus size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>添加学生</span>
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
            label="学生名单滚动区域"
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
                label="班级管理快捷操作栏"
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

      {/* 添加学生：桌面端 Dialog / 移动端 BottomSheet */}
      {isDesktop ? (
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogContent
            title="添加学生"
            description="填写学号与姓名后立即加入本班名单。"
          >
            <AddStudentContent
              classId={classMeta.id}
              onCancel={() => setAddOpen(false)}
              onAdded={handleStudentAdded}
            />
          </DialogContent>
        </Dialog>
      ) : (
        <BottomSheet
          open={addOpen}
          onOpenChange={setAddOpen}
          title="添加学生"
          description="填写学号与姓名加入本班。"
          detents={[0.62, 0.88]}
          closeLabel="关闭"
        >
          <AddStudentContent
            classId={classMeta.id}
            onCancel={() => setAddOpen(false)}
            onAdded={handleStudentAdded}
          />
        </BottomSheet>
      )}

      {/* 学生个人学情与答卷明细（复用学情监控组件） */}
      {studentMonitorMounted && (
        <StudentMonitorPanel
          student={activeStudent}
          classId={classMeta.id}
          subjectKey="all"
          range="30d"
          serverNowMs={serverNowMs}
          isDesktop={isDesktop}
          allowFilters
          onClose={() => setActiveStudent(null)}
        />
      )}

      {/* 导入学生：桌面端 Drawer / 移动端 BottomSheet */}
      {isDesktop ? (
        <Drawer open={importOpen} onOpenChange={setImportOpen}>
          <DrawerContent
            side="right"
            title="导入学生"
            description="上传由模板导出的 .xlsx 文件，预检无误后批量导入本班。"
          >
            {importMounted && (
              <ImportStudentsContent
                classId={classMeta.id}
                onCancel={() => setImportOpen(false)}
                onImported={(d) => {
                  setImportOpen(false);
                  toast({
                    type: "success",
                    title: `导入完成：新增 ${d.createdStudents} 人，加入本班 ${d.enrolled} 人`,
                    description:
                      d.skipped || d.nameConflicts || d.invalid
                        ? `跳过 ${d.skipped} · 姓名冲突 ${d.nameConflicts} · 异常 ${d.invalid}`
                        : undefined,
                  });
                  router.refresh();
                }}
              />
            )}
          </DrawerContent>
        </Drawer>
      ) : (
        <BottomSheet
          open={importOpen}
          onOpenChange={setImportOpen}
          title="导入学生"
          description="上传 .xlsx 名单文件并预检。"
          detents={[0.78, 0.94]}
          closeLabel="关闭"
        >
          {importMounted && (
            <ImportStudentsContent
              classId={classMeta.id}
              onCancel={() => setImportOpen(false)}
              onImported={(d) => {
                setImportOpen(false);
                toast({
                  type: "success",
                  title: `导入完成：新增 ${d.createdStudents} 人，加入本班 ${d.enrolled} 人`,
                  description:
                    d.skipped || d.nameConflicts || d.invalid
                      ? `跳过 ${d.skipped} · 姓名冲突 ${d.nameConflicts} · 异常 ${d.invalid}`
                      : undefined,
                });
                router.refresh();
              }}
            />
          )}
        </BottomSheet>
      )}
    </TeacherShell>
  );
}
