"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Filter,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { SubjectOption } from "@/components/teacher/subject-combobox";
import { cn } from "@/lib/utils";

export type ExamSummary = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  paperId: number | null;
  paperName: string | null;
  allowRepeat: boolean;
  repeatLimit: number | null;
  deadline: string | null;
  timeLimitSec: number | null;
  questionCount: number;
  attemptCount: number;
  classes: { id: number; name: string }[];
  createdAt: string;
  deletedAt: string | null;
};

type ClassOption = { id: number; name: string };
type StatusFilter = "all_active" | "active" | "expired" | "archived";

const PAGE_SIZE = 10;

function statusOf(e: ExamSummary): "active" | "expired" | "archived" {
  if (e.deletedAt) return "archived";
  if (e.deadline && new Date(e.deadline) < new Date()) return "expired";
  return "active";
}

export function ExamList({
  initialExams,
  classes,
  subjects,
}: {
  initialExams: ExamSummary[];
  classes: ClassOption[];
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const [exams, setExams] = useState<ExamSummary[]>(initialExams);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all_active");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "EXAM" | "PRACTICE">("ALL");
  const [classFilter, setClassFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"created" | "deadline" | "attempts">("created");
  const [page, setPage] = useState(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ExamSummary | null>(null);
  const [copyTarget, setCopyTarget] = useState<ExamSummary | null>(null);
  const [copyName, setCopyName] = useState("");
  const [copyClassIds, setCopyClassIds] = useState<number[]>([]);
  const [copyDeadline, setCopyDeadline] = useState("");
  const [busy, setBusy] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      const isEditing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (e.key === "/" && !isEditing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        setPage(1);
        searchRef.current?.blur();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function reloadExams() {
    try {
      const res = await fetch("/api/exams?includeArchived=1", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) setExams(json.data);
    } catch {
      router.refresh();
    }
  }

  const terms = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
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
    const st = statusOf(e);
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

  const statusCounts = useMemo(() => {
    const c = { all_active: 0, active: 0, expired: 0, archived: 0 };
    for (const e of exams) {
      if (!matchDimensions(e, { ignoreStatus: true })) continue;
      const st = statusOf(e);
      c[st] += 1;
      if (st !== "archived") c.all_active += 1;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, terms, typeFilter, classFilter, subjectFilter]);

  const typeCounts = useMemo(() => {
    const c = { ALL: 0, EXAM: 0, PRACTICE: 0 };
    for (const e of exams) {
      if (!matchDimensions(e, { ignoreType: true })) continue;
      c.ALL += 1;
      c[e.type] += 1;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exams, terms, statusFilter, classFilter, subjectFilter]);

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
  }, [exams, terms, statusFilter, typeFilter, subjectFilter]);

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
  }, [exams, terms, statusFilter, typeFilter, classFilter]);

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
  }, [exams, terms, statusFilter, typeFilter, classFilter, subjectFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/exams/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(json.data.softDeleted ? "已下架（保留历史作答记录）" : "已彻底删除");
      setDeleteTarget(null);
      await reloadExams();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function restoreExam(exam: ExamSummary) {
    try {
      const res = await fetch(`/api/exams/${exam.id}/restore`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "恢复失败");
      toast.success(`已恢复上架「${exam.name}」`);
      await reloadExams();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    }
  }

  function openCopyDialog(e: ExamSummary) {
    setCopyTarget(e);
    setCopyName(`${e.name}（副本）`);
    setCopyClassIds(e.classes.map((c) => c.id));
    if (e.deadline) {
      const d = new Date(e.deadline);
      const pad = (n: number) => String(n).padStart(2, "0");
      setCopyDeadline(
        Number.isNaN(d.getTime())
          ? ""
          : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
      );
    } else {
      setCopyDeadline("");
    }
  }

  async function submitCopy(ev: React.FormEvent) {
    ev.preventDefault();
    if (!copyTarget || copyClassIds.length === 0) {
      toast.error("请至少选择一个参与班级");
      return;
    }
    setBusy(true);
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
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      toast.success(`已复制发布「${json.data.name}」`);
      setCopyTarget(null);
      await reloadExams();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "复制失败");
    } finally {
      setBusy(false);
    }
  }

  const facetItemCls = (active: boolean, count: number) =>
    cn(
      "flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-sm transition-all duration-300",
      active ? "bg-primary-container font-medium text-primary" : "text-on-surface hover:bg-surface-container",
      !active && count === 0 && "cursor-not-allowed opacity-35 hover:bg-transparent",
    );

  const facetPanel = (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          状态
        </p>
        {(
          [
            ["all_active", "全部（不含已下架）", statusCounts.all_active],
            ["active", "进行中", statusCounts.active],
            ["expired", "已截止", statusCounts.expired],
            ["archived", "已下架", statusCounts.archived],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            disabled={statusFilter !== key && count === 0}
            onClick={() => {
              setStatusFilter(key);
              setPage(1);
            }}
            className={facetItemCls(statusFilter === key, count)}
          >
            <span>{label}</span>
            <span className="tabular-nums text-xs">{count}</span>
          </button>
        ))}
      </div>

      <div>
        <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          类型
        </p>
        {(
          [
            ["ALL", "全部类型", typeCounts.ALL],
            ["EXAM", "考试", typeCounts.EXAM],
            ["PRACTICE", "练习", typeCounts.PRACTICE],
          ] as const
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            disabled={typeFilter !== key && count === 0}
            onClick={() => {
              setTypeFilter(key);
              setPage(1);
            }}
            className={facetItemCls(typeFilter === key, count)}
          >
            <span>{label}</span>
            <span className="tabular-nums text-xs">{count}</span>
          </button>
        ))}
      </div>

      <div>
        <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          参与班级
        </p>
        <button
          type="button"
          onClick={() => {
            setClassFilter("all");
            setPage(1);
          }}
          className={facetItemCls(classFilter === "all", classCounts.all)}
        >
          <span>全部班级</span>
          <span className="tabular-nums text-xs">{classCounts.all}</span>
        </button>
        {classes.map((c) => {
          const count = classCounts.m.get(c.id) ?? 0;
          return (
            <button
              key={c.id}
              type="button"
              disabled={classFilter !== String(c.id) && count === 0}
              onClick={() => {
                setClassFilter(String(c.id));
                setPage(1);
              }}
              className={facetItemCls(classFilter === String(c.id), count)}
            >
              <span className="truncate">{c.name}</span>
              <span className="tabular-nums text-xs">{count}</span>
            </button>
          );
        })}
      </div>

      <div>
        <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          所属科目
        </p>
        <button
          type="button"
          onClick={() => {
            setSubjectFilter("all");
            setPage(1);
          }}
          className={facetItemCls(subjectFilter === "all", subjectCounts.all)}
        >
          <span>全部科目</span>
          <span className="tabular-nums text-xs">{subjectCounts.all}</span>
        </button>
        {subjects.map((s) => {
          const count = subjectCounts.m.get(s.id) ?? 0;
          return (
            <button
              key={s.id}
              type="button"
              disabled={subjectFilter !== String(s.id) && count === 0}
              onClick={() => {
                setSubjectFilter(String(s.id));
                setPage(1);
              }}
              className={facetItemCls(subjectFilter === String(s.id), count)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="truncate">{s.name}</span>
              </span>
              <span className="tabular-nums text-xs">{count}</span>
            </button>
          );
        })}
        <button
          type="button"
          disabled={subjectFilter !== "none" && subjectCounts.none === 0}
          onClick={() => {
            setSubjectFilter("none");
            setPage(1);
          }}
          className={facetItemCls(subjectFilter === "none", subjectCounts.none)}
        >
          <span>未归类</span>
          <span className="tabular-nums text-xs">{subjectCounts.none}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex gap-6">
      <aside className="hidden w-56 shrink-0 min-[861px]:block">
        <Card className="sticky top-6 p-3.5">{facetPanel}</Card>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[220px] flex-1 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-[861px]:hidden"
              onClick={() => setMobileFilterOpen(true)}
            >
              <Filter className="size-4" />
              筛选
            </Button>
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
              <Input
                ref={searchRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="搜索考试名称、科目或班级（/ 聚焦）"
                className="pl-9 pr-8"
              />
              {query && (
                <button
                  type="button"
                  aria-label="清空"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "created" | "deadline" | "attempts")}
              className="w-36"
            >
              <option value="created">最近创建</option>
              <option value="deadline">截止时间</option>
              <option value="attempts">作答人数</option>
            </Select>
            <Link
              href="/teacher/exams/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition hover:bg-primary/90"
            >
              <Plus className="size-4" />
              新建考试
            </Link>
          </div>
        </div>

        {pageItems.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <p className="text-sm text-on-surface-variant">当前筛选条件下暂无考试或练习</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatusFilter("all_active");
                setTypeFilter("ALL");
                setClassFilter("all");
                setSubjectFilter("all");
                setQuery("");
                setPage(1);
              }}
            >
              重置筛选
            </Button>
          </Card>
        ) : (
          <div className="flex flex-col gap-3">
            {pageItems.map((e) => {
              const st = statusOf(e);
              return (
                <Card
                  key={e.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-4 p-4 sm:px-5",
                    st === "expired" && "border-danger/30 bg-danger-container/10",
                    st === "archived" && "opacity-75",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/teacher/exams/${e.id}`}
                        className="text-base font-semibold text-on-surface hover:text-primary"
                      >
                        {e.name}
                      </Link>
                      <Badge variant={e.type === "EXAM" ? "danger" : "primary"}>
                        {e.type === "EXAM" ? "考试" : "练习"}
                      </Badge>
                      {e.subject && (
                        <Badge variant="neutral">
                          <span
                            className="mr-1.5 inline-block size-2 rounded-full"
                            style={{ backgroundColor: e.subjectColor ?? "#007aff" }}
                          />
                          {e.subject}
                        </Badge>
                      )}
                      {st === "active" && (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 size-3" />
                          进行中
                        </Badge>
                      )}
                      {st === "expired" && (
                        <Badge variant="danger">
                          <AlertTriangle className="mr-1 size-3" />
                          已截止
                        </Badge>
                      )}
                      {st === "archived" && (
                        <Badge variant="neutral">
                          <Archive className="mr-1 size-3" />
                          已下架
                        </Badge>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                      <span>{e.questionCount} 题</span>
                      <span className="tabular-nums">{e.attemptCount} 次作答</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3" />
                        {e.classes.map((c) => c.name).join("、") || "未关联班级"}
                      </span>
                      {e.deadline && (
                        <span className={st === "expired" ? "font-medium text-danger" : ""}>
                          截止 {new Date(e.deadline).toLocaleString("zh-CN", { hour12: false })}
                        </span>
                      )}
                      {e.paperName && <span>试卷：{e.paperName}</span>}
                    </div>
                  </div>

                  {/* 移动端与桌面端均保留明确的「统计」与「试卷详情」双入口 */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/teacher/exams/${e.id}/stats`}
                      className={cn(
                        "inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-medium transition",
                        e.attemptCount > 0
                          ? "bg-primary text-on-primary hover:bg-primary/90"
                          : "border border-outline-variant text-on-surface hover:bg-surface-container",
                      )}
                    >
                      <BarChart3 className="size-3.5" />
                      统计
                    </Link>
                    <Link
                      href={`/teacher/exams/${e.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-surface hover:bg-surface-container"
                    >
                      <FileText className="size-3.5" />
                      详情
                    </Link>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label="更多操作">
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openCopyDialog(e)}>
                          <Copy className="size-4" />
                          复制考试（发给其他班）
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {st === "archived" ? (
                          <DropdownMenuItem onClick={() => restoreExam(e)}>
                            <RotateCcw className="size-4" />
                            恢复上架
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onClick={() => setDeleteTarget(e)}
                          >
                            <Trash2 className="size-4" />
                            {e.attemptCount > 0 ? "下架归档" : "删除"}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-on-surface-variant">
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 场
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-4" />
                上一页
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                下一页
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* 移动端筛选抽屉 */}
      <Dialog open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>筛选考试与练习</DialogTitle>
          </DialogHeader>
          {facetPanel}
        </DialogContent>
      </Dialog>

      {/* 复制考试弹窗 */}
      <Dialog open={!!copyTarget} onOpenChange={(o) => !o && setCopyTarget(null)}>
        <DialogContent>
          <form onSubmit={submitCopy} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>复制发布考试</DialogTitle>
              <DialogDescription>
                直接克隆原试卷题目快照生成新考试，互不影响统计成绩。
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>新考试名称</Label>
                <Input value={copyName} onChange={(e) => setCopyName(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>参与班级</Label>
                <div className="flex flex-wrap gap-2">
                  {classes.map((c) => {
                    const checked = copyClassIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant px-3 py-1.5 text-xs"
                      >
                        <Checkbox
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) setCopyClassIds((prev) => [...prev, c.id]);
                            else setCopyClassIds((prev) => prev.filter((id) => id !== c.id));
                          }}
                        />
                        {c.name}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>截止时间（可选）</Label>
                <Input
                  type="datetime-local"
                  value={copyDeadline}
                  onChange={(e) => setCopyDeadline(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCopyTarget(null)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "创建中…" : "确认复制发布"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 下架 / 删除确认 */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              确认{deleteTarget && deleteTarget.attemptCount > 0 ? "下架" : "删除"}「{deleteTarget?.name}」？
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && deleteTarget.attemptCount > 0
                ? "已有学生作答，将转为下架归档状态，学生端不可访问但历史成绩完整保留（可随时恢复上架）。"
                : "尚无作答记录，将彻底删除该场考试。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
            >
              {busy ? "处理中…" : "确认"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
