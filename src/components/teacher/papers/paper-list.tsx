"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Filter,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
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
import type { SubjectOption } from "@/components/teacher/subject-combobox";
import { cn } from "@/lib/utils";

export type PaperSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  visibility: "PRIVATE" | "DEPARTMENT";
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  ownerId: number;
  ownerName: string;
  copiedFromTeacherName: string | null;
  questionCount: number;
  totalScore: number;
  publishedCount: number;
  createdAt: string;
  updatedAt: string;
};

type PaperPayload = {
  ownPapers: PaperSummary[];
  savedPapers: PaperSummary[];
  sharedPapers: PaperSummary[];
  subjects: SubjectOption[];
};

const PAGE_SIZE = 10;

export function PaperList({ initialData }: { initialData: PaperPayload }) {
  const router = useRouter();
  const [data, setData] = useState<PaperPayload>(initialData);
  const [scope, setScope] = useState<"mine" | "shared">("mine");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "count">("updated");
  const [page, setPage] = useState(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaperSummary | null>(null);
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

  async function reloadData() {
    try {
      const res = await fetch("/api/papers", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) setData(json.data);
    } catch {
      router.refresh();
    }
  }

  const minePool = useMemo(
    () => [...data.ownPapers, ...data.savedPapers],
    [data.ownPapers, data.savedPapers],
  );
  const activePool = scope === "mine" ? minePool : data.sharedPapers;

  const terms = useMemo(
    () => query.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [query],
  );

  const matchesSearchAndPin = (p: PaperSummary) => {
    if (scope === "mine" && pinnedOnly && !p.isPinned) return false;
    if (terms.length === 0) return true;
    const hay = `${p.name} ${p.subject ?? ""} ${p.ownerName}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };

  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    let uncategorized = 0;
    for (const p of activePool) {
      if (!matchesSearchAndPin(p)) continue;
      total += 1;
      if (p.subjectId != null) {
        const key = String(p.subjectId);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      } else {
        uncategorized += 1;
      }
    }
    return { counts, total, uncategorized };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePool, scope, pinnedOnly, terms]);

  const filtered = useMemo(() => {
    const list = activePool.filter((p) => {
      if (!matchesSearchAndPin(p)) return false;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePool, scope, pinnedOnly, terms, subjectFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function togglePin(p: PaperSummary) {
    try {
      const res = await fetch(`/api/papers/${p.id}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !p.isPinned }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(!p.isPinned ? "已置顶" : "已取消置顶");
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "置顶失败");
    }
  }

  async function toggleSave(p: PaperSummary) {
    try {
      const res = await fetch(`/api/papers/${p.id}/save`, {
        method: p.isSaved ? "DELETE" : "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(p.isSaved ? "已取消收藏" : "已收藏至「我的试卷」");
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function copyPaper(p: PaperSummary) {
    try {
      const res = await fetch(`/api/papers/${p.id}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      toast.success(
        `已复制为个人私有副本「${json.data.name ?? p.name}」，可在需要时手动设为系部共享`,
      );
      setScope("mine");
      setSubjectFilter("all");
      setPage(1);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "复制失败");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/papers/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已删除试卷「${deleteTarget.name}」`);
      setDeleteTarget(null);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  const facetPanel = (
    <div className="flex flex-col gap-5">
      <div>
        <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          试卷范围
        </p>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => {
              setScope("mine");
              setSubjectFilter("all");
              setPage(1);
            }}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition",
              scope === "mine"
                ? "bg-primary-container text-primary"
                : "text-on-surface hover:bg-surface-container",
            )}
          >
            <span>我的试卷</span>
            <span className="tabular-nums text-xs opacity-80">{minePool.length}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScope("shared");
              setPinnedOnly(false);
              setSubjectFilter("all");
              setPage(1);
            }}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition",
              scope === "shared"
                ? "bg-primary-container text-primary"
                : "text-on-surface hover:bg-surface-container",
            )}
          >
            <span>系部共享</span>
            <span className="tabular-nums text-xs opacity-80">{data.sharedPapers.length}</span>
          </button>
        </div>
      </div>

      {scope === "mine" && (
        <div>
          <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            快捷筛选
          </p>
          <button
            type="button"
            onClick={() => {
              setPinnedOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              "flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition",
              pinnedOnly
                ? "bg-primary-container text-primary"
                : "text-on-surface hover:bg-surface-container",
            )}
          >
            <span className="flex items-center gap-2">
              <Pin className="size-3.5" />
              仅看已置顶
            </span>
            <span className="tabular-nums text-xs opacity-80">
              {minePool.filter((p) => p.isPinned).length}
            </span>
          </button>
        </div>
      )}

      <div>
        <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          按科目课程
        </p>
        <div className="flex flex-col gap-0.5">
          <button
            type="button"
            onClick={() => {
              setSubjectFilter("all");
              setPage(1);
            }}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition",
              subjectFilter === "all"
                ? "bg-primary-container font-medium text-primary"
                : "text-on-surface hover:bg-surface-container",
            )}
          >
            <span>全部科目</span>
            <span className="tabular-nums text-xs">{subjectCounts.total}</span>
          </button>

          {data.subjects.map((sub) => {
            const count = subjectCounts.counts.get(String(sub.id)) ?? 0;
            const disabled = count === 0 && subjectFilter !== String(sub.id);
            return (
              <button
                key={sub.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setSubjectFilter(String(sub.id));
                  setPage(1);
                }}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-all duration-300",
                  subjectFilter === String(sub.id)
                    ? "bg-primary-container font-medium text-primary"
                    : "text-on-surface hover:bg-surface-container",
                  disabled && "cursor-not-allowed opacity-35 hover:bg-transparent",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span className="truncate">{sub.name}</span>
                </span>
                <span className="tabular-nums text-xs">{count}</span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={subjectCounts.uncategorized === 0 && subjectFilter !== "none"}
            onClick={() => {
              setSubjectFilter("none");
              setPage(1);
            }}
            className={cn(
              "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-all duration-300",
              subjectFilter === "none"
                ? "bg-primary-container font-medium text-primary"
                : "text-on-surface hover:bg-surface-container",
              subjectCounts.uncategorized === 0 &&
                subjectFilter !== "none" &&
                "cursor-not-allowed opacity-35 hover:bg-transparent",
            )}
          >
            <span>未归类</span>
            <span className="tabular-nums text-xs">{subjectCounts.uncategorized}</span>
          </button>
        </div>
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
                placeholder="搜索试卷名称、科目或创建教师（/ 聚焦）"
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
              onChange={(e) => {
                setSortBy(e.target.value as "updated" | "name" | "count");
                setPage(1);
              }}
              className="w-36"
            >
              <option value="updated">最近更新</option>
              <option value="name">名称排序</option>
              <option value="count">题目数排序</option>
            </Select>
            <Link
              href="/teacher/papers/new"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition hover:bg-primary/90"
            >
              <Plus className="size-4" />
              新建试卷
            </Link>
          </div>
        </div>

        {pageItems.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <p className="text-sm text-on-surface-variant">当前条件下暂无试卷</p>
            {(query || subjectFilter !== "all" || pinnedOnly) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setSubjectFilter("all");
                  setPinnedOnly(false);
                  setPage(1);
                }}
              >
                清除筛选条件
              </Button>
            )}
          </Card>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
            {pageItems.map((p) => (
              <div
                key={`${p.origin}-${p.id}`}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/45 px-5 py-4 transition last:border-b-0 hover:bg-surface-container-low/55"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {p.isPinned && scope === "mine" && (
                      <Pin className="size-3.5 shrink-0 text-primary" />
                    )}
                    <Link
                      href={`/teacher/papers/${p.id}`}
                      className="truncate text-base font-semibold text-on-surface hover:text-primary"
                    >
                      {p.name}
                    </Link>
                    {p.subject && (
                      <Badge variant="neutral">
                        <span
                          className="mr-1.5 inline-block size-2 rounded-full"
                          style={{ backgroundColor: p.subjectColor ?? "#007aff" }}
                        />
                        {p.subject}
                      </Badge>
                    )}
                    {p.origin === "own" ? (
                      <Badge variant={p.visibility === "DEPARTMENT" ? "primary" : "neutral"}>
                        {p.visibility === "DEPARTMENT" ? "系部共享" : "私有"}
                      </Badge>
                    ) : (
                      <Badge variant="primary">引用自 {p.ownerName}</Badge>
                    )}
                    {p.copiedFromTeacherName && (
                      <Badge variant="neutral">复制自 {p.copiedFromTeacherName}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {p.questionCount} 题 · 总分 {p.totalScore} 分 · 已发布 {p.publishedCount} 场考试 · 创建人 {p.ownerName}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/teacher/exams/new?paperId=${p.id}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-on-primary hover:bg-primary/90"
                  >
                    <Send className="size-3.5" />
                    发布考试
                  </Link>
                  <Link
                    href={`/teacher/papers/${p.id}`}
                    className="inline-flex h-8 items-center rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-surface hover:bg-surface-container"
                  >
                    {p.origin === "own" ? "编排试卷" : "只读预览"}
                  </Link>

                  {p.origin !== "own" && (
                    <Button
                      variant={p.isSaved ? "outline" : "secondary"}
                      size="sm"
                      onClick={() => toggleSave(p)}
                    >
                      {p.isSaved ? (
                        <BookmarkCheck className="size-3.5" />
                      ) : (
                        <Bookmark className="size-3.5" />
                      )}
                      {p.isSaved ? "已收藏" : "收藏"}
                    </Button>
                  )}

                  {scope === "mine" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => togglePin(p)}
                      aria-label={p.isPinned ? "取消置顶" : "置顶"}
                    >
                      <Pin className={cn("size-4", p.isPinned && "text-primary")} />
                    </Button>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="更多操作">
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => copyPaper(p)}>
                        <Copy className="size-4" />
                        复制为新试卷副本
                      </DropdownMenuItem>
                      {p.origin === "own" && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onClick={() => setDeleteTarget(p)}
                          >
                            <Trash2 className="size-4" />
                            删除试卷
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-on-surface-variant">
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 份试卷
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

      <Dialog open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>筛选试卷</DialogTitle>
          </DialogHeader>
          {facetPanel}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除试卷「{deleteTarget?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              已基于该试卷发布的考试及其题目快照完全不受影响。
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
              {busy ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
