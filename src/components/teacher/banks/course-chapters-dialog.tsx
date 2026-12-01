"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Check,
  GitMerge,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type CourseChapterSubject = {
  id: number;
  name: string;
  color?: string;
};

export type CourseChapterItem = {
  id: number;
  name: string;
  sortOrder: number;
  questionCount: number;
};

export type CourseChaptersDialogProps = {
  subjects: CourseChapterSubject[];
  defaultSubjectId?: number | null;
  triggerLabel?: string;
  onChanged?: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function resolveInitialSubjectId(
  subjects: CourseChapterSubject[],
  defaultSubjectId?: number | null,
): number | null {
  if (defaultSubjectId != null && subjects.some((s) => s.id === defaultSubjectId)) {
    return defaultSubjectId;
  }
  return subjects[0]?.id ?? null;
}

export function CourseChaptersDialog({
  subjects,
  defaultSubjectId,
  triggerLabel = "课程章节",
  onChanged,
  open: controlledOpen,
  onOpenChange,
}: CourseChaptersDialogProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(() =>
    resolveInitialSubjectId(subjects, defaultSubjectId),
  );
  const [chapters, setChapters] = useState<CourseChapterItem[]>([]);
  const [loadedSubjectId, setLoadedSubjectId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mergeConfirmOpen, setMergeConfirmOpen] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState<number | null>(null);

  const activeSubjectId = useMemo(() => {
    if (selectedSubjectId != null && subjects.some((s) => s.id === selectedSubjectId)) {
      return selectedSubjectId;
    }
    return resolveInitialSubjectId(subjects, defaultSubjectId);
  }, [selectedSubjectId, subjects, defaultSubjectId]);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === activeSubjectId) ?? null,
    [subjects, activeSubjectId],
  );

  const resetTransientState = useCallback(() => {
    setNewName("");
    setEditingId(null);
    setEditingName("");
    setSelectedIds([]);
    setMergeConfirmOpen(false);
    setMergeTargetId(null);
  }, []);

  const loadChapters = useCallback(async (subjectId: number) => {
    try {
      const res = await fetch(`/api/subjects/${subjectId}/chapters`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "加载课程章节失败");
      }
      setChapters(Array.isArray(json.data?.chapters) ? json.data.chapters : []);
      setLoadedSubjectId(subjectId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载课程章节失败");
      setChapters([]);
      setLoadedSubjectId(subjectId);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || activeSubjectId == null) return;
    const controller = new AbortController();
    fetch(`/api/subjects/${activeSubjectId}/chapters`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载课程章节失败");
        }
        setChapters(Array.isArray(json.data?.chapters) ? json.data.chapters : []);
        setLoadedSubjectId(activeSubjectId);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.error(err instanceof Error ? err.message : "加载课程章节失败");
        setChapters([]);
        setLoadedSubjectId(activeSubjectId);
      });
    return () => controller.abort();
  }, [isOpen, activeSubjectId]);

  const loading = isOpen && activeSubjectId != null && loadedSubjectId !== activeSubjectId;

  function handleOpenChange(next: boolean) {
    if (next) {
      setSelectedSubjectId(resolveInitialSubjectId(subjects, defaultSubjectId));
      setLoadedSubjectId(null);
      resetTransientState();
    } else {
      resetTransientState();
    }
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  }

  function handleSubjectChange(nextId: number) {
    setSelectedSubjectId(nextId);
    resetTransientState();
  }

  function notifyChanged() {
    router.refresh();
    onChanged?.();
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || activeSubjectId == null) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${activeSubjectId}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "添加章节失败");
      setChapters((prev) => [...prev, json.data]);
      setNewName("");
      toast.success(`已添加章节「${json.data.name}」`);
      notifyChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "添加章节失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveRename(chapter: CourseChapterItem) {
    if (activeSubjectId == null) return;
    const trimmed = editingName.trim();
    if (!trimmed) {
      toast.error("章节名称不能为空");
      return;
    }
    if (trimmed === chapter.name) {
      setEditingId(null);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${activeSubjectId}/chapters/${chapter.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "重命名失败");
      setChapters((prev) => prev.map((c) => (c.id === chapter.id ? json.data : c)));
      setEditingId(null);
      toast.success(`已重命名为「${json.data.name}」`);
      notifyChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "重命名失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (activeSubjectId == null) return;
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= chapters.length) return;
    const previous = chapters;
    const next = chapters.slice();
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    setChapters(next);
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${activeSubjectId}/chapters/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterIds: next.map((c) => c.id) }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "调整排序失败");
      toast.success("章节顺序已更新");
      notifyChanged();
    } catch (err) {
      setChapters(previous);
      toast.error(err instanceof Error ? err.message : "调整排序失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(chapter: CourseChapterItem) {
    if (activeSubjectId == null) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${activeSubjectId}/chapters/${chapter.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 409) {
          void loadChapters(activeSubjectId);
        }
        throw new Error(json?.error?.message ?? "删除章节失败");
      }
      setChapters((prev) => prev.filter((c) => c.id !== chapter.id));
      setSelectedIds((prev) => prev.filter((id) => id !== chapter.id));
      toast.success(`已删除章节「${chapter.name}」`);
      notifyChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除章节失败");
    } finally {
      setBusy(false);
    }
  }

  const selectedChapters = useMemo(
    () => chapters.filter((c) => selectedIds.includes(c.id)),
    [chapters, selectedIds],
  );

  const resolvedMergeTargetId = useMemo(() => {
    if (mergeTargetId != null && selectedChapters.some((c) => c.id === mergeTargetId)) {
      return mergeTargetId;
    }
    return selectedChapters[0]?.id ?? null;
  }, [mergeTargetId, selectedChapters]);

  async function handleConfirmMerge() {
    if (activeSubjectId == null || resolvedMergeTargetId == null || selectedChapters.length < 2) {
      return;
    }
    const sourceChapterIds = selectedChapters
      .map((c) => c.id)
      .filter((id) => id !== resolvedMergeTargetId);
    if (sourceChapterIds.length === 0) return;

    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${activeSubjectId}/chapters/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetChapterId: resolvedMergeTargetId,
          sourceChapterIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "合并章节失败");
      toast.success(
        `已合并 ${json.data.mergedCount} 个章节至「${json.data.targetChapterName}」（迁移 ${json.data.movedQuestions} 题）`,
      );
      setSelectedIds([]);
      setMergeConfirmOpen(false);
      setMergeTargetId(null);
      await loadChapters(activeSubjectId);
      notifyChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "合并章节失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {!isControlled && (
        <DialogTrigger asChild>
          <Button type="button" variant="outline" size="sm" disabled={subjects.length === 0}>
            <BookMarked className="size-4" />
            {triggerLabel}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-2rem)] flex-col gap-4 overflow-y-auto p-4 sm:max-w-2xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span>课程章节大纲</span>
            {subjects.length === 1 && activeSubject && (
              <Badge variant="neutral">
                <span
                  className="mr-1.5 inline-block size-2 rounded-full"
                  style={{ backgroundColor: activeSubject.color ?? "#007aff" }}
                />
                {activeSubject.name}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            管理课程章节顺序、重命名或合并章节，题目与学生自主刷题目录将自动同步。
          </DialogDescription>
        </DialogHeader>

        {subjects.length === 0 ? (
          <p className="rounded-xl border border-outline-variant/60 px-4 py-8 text-center text-sm text-on-surface-variant">
            暂无可用课程科目，请先在新建或编辑题库时关联所属科目。
          </p>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            {subjects.length > 1 && (
              <Select
                value={activeSubjectId != null ? String(activeSubjectId) : ""}
                onChange={(e) => handleSubjectChange(Number(e.target.value))}
                disabled={busy}
                aria-label="选择课程科目"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}

            <form onSubmit={handleAdd} className="flex items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="新增章节名称（如 第1章 导论）"
                maxLength={100}
                disabled={busy || activeSubjectId == null}
                className="min-w-0 flex-1"
              />
              <Button
                type="submit"
                size="sm"
                disabled={busy || !newName.trim() || activeSubjectId == null}
                className="shrink-0"
              >
                <Plus className="size-4" />
                添加
              </Button>
            </form>

            {selectedChapters.length >= 2 && (
              <div className="flex flex-col gap-2.5 rounded-xl border border-primary/30 bg-primary-container/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-on-surface">
                    已选 {selectedChapters.length} 个章节
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {!mergeConfirmOpen && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setMergeTargetId(selectedChapters[0]?.id ?? null);
                          setMergeConfirmOpen(true);
                        }}
                      >
                        <GitMerge className="size-3.5" />
                        合并选中章节
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setSelectedIds([]);
                        setMergeConfirmOpen(false);
                        setMergeTargetId(null);
                      }}
                    >
                      取消选择
                    </Button>
                  </div>
                </div>

                {mergeConfirmOpen && (
                  <div className="flex flex-col gap-2 border-t border-primary/20 pt-2.5">
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                      <span className="shrink-0 text-xs font-medium text-on-surface">目标章节</span>
                      <Select
                        value={resolvedMergeTargetId != null ? String(resolvedMergeTargetId) : ""}
                        onChange={(e) => setMergeTargetId(Number(e.target.value))}
                        disabled={busy}
                        className="h-9 min-w-0 flex-1"
                        aria-label="选择合并目标章节"
                      >
                        {selectedChapters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}（{c.questionCount} 题）
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-on-surface-variant">
                        其余 {selectedChapters.length - 1} 个章节的题目将迁入目标章节并删除原章节。
                      </p>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => setMergeConfirmOpen(false)}
                        >
                          取消
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy || resolvedMergeTargetId == null}
                          onClick={handleConfirmMerge}
                        >
                          {busy ? "合并中…" : "确认合并"}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-outline-variant/60">
              {loading ? (
                <p className="px-4 py-10 text-center text-sm text-on-surface-variant">加载中…</p>
              ) : chapters.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-on-surface-variant">
                  该科目暂无章节，可在上方添加或在录题时自动生成。
                </p>
              ) : (
                <div className="divide-y divide-outline-variant/50">
                  {chapters.map((ch, idx) => {
                    const isEditing = editingId === ch.id;
                    const isChecked = selectedIds.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 hover:bg-surface-container-low/50"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <Checkbox
                            checked={isChecked}
                            disabled={busy}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelectedIds((prev) =>
                                checked ? [...prev, ch.id] : prev.filter((id) => id !== ch.id),
                              );
                            }}
                            aria-label={`选择章节 ${ch.name}`}
                          />
                          <span className="w-6 shrink-0 text-center text-xs tabular-nums text-on-surface-variant">
                            {idx + 1}
                          </span>

                          {isEditing ? (
                            <div className="flex min-w-0 flex-1 items-center gap-1.5">
                              <Input
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleSaveRename(ch);
                                  } else if (e.key === "Escape") {
                                    setEditingId(null);
                                  }
                                }}
                                maxLength={100}
                                disabled={busy}
                                autoFocus
                                className="h-8 min-w-0 flex-1 text-sm"
                                aria-label="编辑章节名称"
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-8 shrink-0 text-success hover:text-success"
                                disabled={busy}
                                onClick={() => void handleSaveRename(ch)}
                                aria-label="保存章节名称"
                              >
                                <Check className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="size-8 shrink-0"
                                disabled={busy}
                                onClick={() => setEditingId(null)}
                                aria-label="取消重命名"
                              >
                                <X className="size-4" />
                              </Button>
                            </div>
                          ) : (
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span className="truncate text-sm font-medium text-on-surface">
                                {ch.name}
                              </span>
                              <Badge variant="neutral" className="shrink-0 tabular-nums">
                                {ch.questionCount} 题
                              </Badge>
                            </div>
                          )}
                        </div>

                        {!isEditing && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              disabled={busy || idx === 0}
                              onClick={() => void handleMove(idx, -1)}
                              aria-label={`上移 ${ch.name}`}
                              title="上移"
                            >
                              <ArrowUp className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              disabled={busy || idx === chapters.length - 1}
                              onClick={() => void handleMove(idx, 1)}
                              aria-label={`下移 ${ch.name}`}
                              title="下移"
                            >
                              <ArrowDown className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              disabled={busy}
                              onClick={() => {
                                setEditingId(ch.id);
                                setEditingName(ch.name);
                              }}
                              aria-label={`重命名 ${ch.name}`}
                              title="重命名"
                            >
                              <Pencil className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-8 text-danger hover:text-danger disabled:text-on-surface-variant"
                              disabled={busy || ch.questionCount > 0}
                              onClick={() => void handleDelete(ch)}
                              aria-label={`删除 ${ch.name}`}
                              title={
                                ch.questionCount > 0
                                  ? `该章节下仍有 ${ch.questionCount} 道题目，请先合并或移出后再删除`
                                  : "删除章节"
                              }
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              关闭
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
