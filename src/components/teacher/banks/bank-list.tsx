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
  Globe,
  Lock,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { SubjectCombobox, type SubjectOption } from "@/components/teacher/subject-combobox";
import { CourseChaptersDialog } from "@/components/teacher/banks/course-chapters-dialog";
import { cn } from "@/lib/utils";

export type BankSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  visibility: "PRIVATE" | "DEPARTMENT";
  allowSelfPractice: boolean;
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  ownerId: number;
  ownerName: string;
  copiedFromId: number | null;
  copiedFromTeacherName: string | null;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
};

type BankPayload = {
  ownBanks: BankSummary[];
  savedBanks: BankSummary[];
  sharedBanks: BankSummary[];
  subjects: SubjectOption[];
};

const PAGE_SIZE = 10;

export function BankList({ initialData }: { initialData: BankPayload }) {
  const router = useRouter();
  const [data, setData] = useState<BankPayload>(initialData);
  const [scope, setScope] = useState<"mine" | "shared">("mine");
  const [subjectFilter, setSubjectFilter] = useState<string>("all"); // "all" | "none" | String(subjectId) | name
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "count">("updated");
  const [page, setPage] = useState(1);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // 新建 / 编辑弹窗
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BankSummary | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [visibility, setVisibility] = useState<"DEPARTMENT" | "PRIVATE">("DEPARTMENT");
  const [allowSelfPractice, setAllowSelfPractice] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BankSummary | null>(null);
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

  // 动态分面计数（基于当前 scope + pinnedOnly + 搜索词，过滤掉 subject 条件）
  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const matchesSearchAndPin = (b: BankSummary) => {
    if (scope === "mine" && pinnedOnly && !b.isPinned) return false;
    if (terms.length === 0) return true;
    const hay = `${b.name} ${b.subject ?? ""} ${b.ownerName}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };

  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    let uncategorized = 0;
    for (const b of activePool) {
      if (!matchesSearchAndPin(b)) continue;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePool, scope, pinnedOnly, terms]);

  const filtered = useMemo(() => {
    const list = activePool.filter((b) => {
      if (!matchesSearchAndPin(b)) return false;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePool, scope, pinnedOnly, terms, subjectFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const activeFilterSubjectId = useMemo(() => {
    const parsed = Number(subjectFilter);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }, [subjectFilter]);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setSubjectId(null);
    setSubjectName("");
    setVisibility("DEPARTMENT");
    setAllowSelfPractice(false);
    setFormOpen(true);
  }

  function openEdit(b: BankSummary) {
    setEditing(b);
    setName(b.name);
    setDescription(b.description ?? "");
    setSubjectId(b.subjectId);
    setSubjectName(b.subject ?? "");
    setVisibility(b.visibility);
    setAllowSelfPractice(b.allowSelfPractice);
    setFormOpen(true);
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editing ? `/api/banks/${editing.id}` : "/api/banks";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          subjectId,
          subject: subjectName.trim() || null,
          visibility,
          allowSelfPractice,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      toast.success(editing ? "题库已更新" : "已新建题库");
      setFormOpen(false);
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function togglePin(b: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${b.id}/pin`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: !b.isPinned }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(!b.isPinned ? "已置顶" : "已取消置顶");
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "置顶失败");
    }
  }

  async function toggleSave(b: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${b.id}/save`, {
        method: b.isSaved ? "DELETE" : "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(b.isSaved ? "已取消收藏引用" : "已收藏引用至「我的题库」");
      await reloadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function copyBank(b: BankSummary) {
    try {
      const res = await fetch(`/api/banks/${b.id}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      toast.success(
        `已复制为个人私有副本「${json.data.name ?? b.name}」（共 ${json.data.questionCount} 题），可在需要时手动设为系部共享`,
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
      const res = await fetch(`/api/banks/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已删除题库「${deleteTarget.name}」`);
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
          资源范围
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
            <span>我的题库</span>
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
            <span className="tabular-nums text-xs opacity-80">{data.sharedBanks.length}</span>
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
              {minePool.filter((b) => b.isPinned).length}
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
      {/* 桌面二级分面栏 */}
      <aside className="hidden w-56 shrink-0 min-[861px]:block">
        <Card className="sticky top-6 p-3.5">{facetPanel}</Card>
      </aside>

      {/* 主列表区 */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full min-w-0 flex-1 items-center gap-2 sm:w-auto sm:min-w-[220px]">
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
                placeholder="搜索题库名称、科目或教师（/ 聚焦）"
                className="pl-9 pr-8"
              />
              {query && (
                <button
                  type="button"
                  aria-label="清空搜索"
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

          <div className="flex flex-wrap items-center gap-2">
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
            <CourseChaptersDialog
              subjects={data.subjects}
              defaultSubjectId={activeFilterSubjectId}
              onChanged={reloadData}
            />
            <Button onClick={openCreate}>
              <Plus className="size-4" />
              新建题库
            </Button>
          </div>
        </div>

        {/* 题库列表 */}
        {pageItems.length === 0 ? (
          <Card className="flex flex-col items-center gap-3 p-12 text-center">
            <p className="text-sm text-on-surface-variant">当前筛选条件下暂无题库</p>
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
            {pageItems.map((b) => (
              <div
                key={`${b.origin}-${b.id}`}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/45 px-5 py-4 transition last:border-b-0 hover:bg-surface-container-low/55"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {b.isPinned && scope === "mine" && (
                      <Pin className="size-3.5 shrink-0 text-primary" />
                    )}
                    <Link
                      href={`/teacher/banks/${b.id}`}
                      className="truncate text-base font-semibold text-on-surface hover:text-primary"
                    >
                      {b.name}
                    </Link>
                    {b.subject && (
                      <Badge variant="neutral">
                        <span
                          className="mr-1.5 inline-block size-2 rounded-full"
                          style={{ backgroundColor: b.subjectColor ?? "#007aff" }}
                        />
                        {b.subject}
                      </Badge>
                    )}
                    {b.origin === "own" ? (
                      <Badge variant={b.visibility === "DEPARTMENT" ? "primary" : "neutral"}>
                        {b.visibility === "DEPARTMENT" ? "系部共享" : "私有"}
                      </Badge>
                    ) : (
                      <Badge variant="primary">引用自 {b.ownerName}</Badge>
                    )}
                    {b.allowSelfPractice && <Badge variant="success">自主刷题已开放</Badge>}
                    {b.copiedFromTeacherName && (
                      <Badge variant="neutral">复制自 {b.copiedFromTeacherName}</Badge>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    共 <span className="font-medium tabular-nums text-on-surface">{b.questionCount}</span>{" "}
                    题 · 创建人 {b.ownerName}
                    {b.description ? ` · ${b.description}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/teacher/banks/${b.id}`}
                    className="inline-flex h-8 items-center rounded-lg border border-outline-variant px-3 text-xs font-medium text-on-surface hover:bg-surface-container"
                  >
                    {b.origin === "own" ? "管理题目" : "只读预览"}
                  </Link>

                  {b.origin !== "own" && (
                    <Button
                      variant={b.isSaved ? "outline" : "default"}
                      size="sm"
                      onClick={() => toggleSave(b)}
                    >
                      {b.isSaved ? (
                        <>
                          <BookmarkCheck className="size-3.5" />
                          已收藏
                        </>
                      ) : (
                        <>
                          <Bookmark className="size-3.5" />
                          收藏引用
                        </>
                      )}
                    </Button>
                  )}

                  {scope === "mine" && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => togglePin(b)}
                      title={b.isPinned ? "取消置顶" : "置顶"}
                      aria-label={b.isPinned ? "取消置顶" : "置顶"}
                    >
                      <Pin className={cn("size-4", b.isPinned && "text-primary")} />
                    </Button>
                  )}

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="更多操作">
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {b.origin === "own" ? (
                        <>
                          <DropdownMenuItem onClick={() => openEdit(b)}>
                            <Pencil className="size-4" />
                            编辑信息与共享设置
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onClick={() => setDeleteTarget(b)}
                          >
                            <Trash2 className="size-4" />
                            删除题库
                          </DropdownMenuItem>
                        </>
                      ) : (
                        <>
                          <DropdownMenuItem onClick={() => copyBank(b)}>
                            <Copy className="size-4" />
                            复制为我的可编辑副本
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => toggleSave(b)}>
                            <Bookmark className="size-4" />
                            {b.isSaved ? "取消收藏引用" : "收藏引用"}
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

        {/* 分页 */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-on-surface-variant">
              第 {safePage} / {totalPages} 页 · 共 {filtered.length} 个题库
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

      {/* 移动端底部筛选面板 */}
      <Dialog open={mobileFilterOpen} onOpenChange={setMobileFilterOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>筛选题库</DialogTitle>
          </DialogHeader>
          {facetPanel}
        </DialogContent>
      </Dialog>

      {/* 新建 / 编辑题库弹窗 */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto">
          <form onSubmit={submitForm} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{editing ? "编辑题库" : "新建题库"}</DialogTitle>
              <DialogDescription>
                默认对本系部教师只读共享；自主刷题开关默认关闭，需主动开启后学生才可刷题。
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bankName">题库名称</Label>
                <Input
                  id="bankName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={80}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>所属科目</Label>
                <SubjectCombobox
                  subjects={data.subjects}
                  valueName={subjectName}
                  selectedId={subjectId}
                  onChange={(next) => {
                    setSubjectId(next.subjectId);
                    setSubjectName(next.subjectName);
                  }}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bankDesc">描述（可选）</Label>
                <Textarea
                  id="bankDesc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  maxLength={500}
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    setVisibility((v) => (v === "DEPARTMENT" ? "PRIVATE" : "DEPARTMENT"))
                  }
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                    visibility === "DEPARTMENT"
                      ? "border-primary bg-primary-container/50 text-primary"
                      : "border-outline-variant text-on-surface",
                  )}
                >
                  <span className="flex items-center gap-2 font-medium">
                    {visibility === "DEPARTMENT" ? (
                      <Globe className="size-4" />
                    ) : (
                      <Lock className="size-4" />
                    )}
                    {visibility === "DEPARTMENT" ? "本系部共享（只读）" : "仅自己私有"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAllowSelfPractice((v) => !v)}
                  className={cn(
                    "flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                    allowSelfPractice
                      ? "border-success bg-success-container text-success"
                      : "border-outline-variant text-on-surface-variant",
                  )}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Sparkles className="size-4" />
                    {allowSelfPractice ? "学生自主刷题：已开启" : "学生自主刷题：关闭"}
                  </span>
                </button>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "保存中…" : editing ? "保存" : "创建"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除确认 */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除题库「{deleteTarget?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              将级联删除库内 {deleteTarget?.questionCount} 道题目及他人收藏引用，但已组卷的试卷和考试快照不受影响。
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
