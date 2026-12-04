"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, GitMerge, GripVertical, Plus, Trash2, X } from "lucide-react";
import {
  AnimatePresence,
  Reorder,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { ExpandingButtonGroup } from "@/components/arc/expanding-button-group/expanding-button-group";
import { InlineEdit } from "@/components/arc/inline-edit/inline-edit";
import { Input } from "@/components/arc/input/input";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import type { CourseChapterItem, SubjectOption } from "./types";
import styles from "./chapter-panel.module.css";

const settle = { bounceStiffness: 520, bounceDamping: 40 };

async function requestSubjectChapters(
  subjectId: number,
  signal?: AbortSignal,
): Promise<CourseChapterItem[]> {
  const res = await fetch(`/api/subjects/${subjectId}/chapters`, {
    cache: "no-store",
    signal,
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json?.error?.message ?? "加载课程章节失败");
  }
  return Array.isArray(json.data?.chapters)
    ? (json.data.chapters as CourseChapterItem[])
    : [];
}

type ChapterActionMode = "add" | "merge" | "delete" | null;

type ChapterRowProps = {
  chapter: CourseChapterItem;
  index: number;
  count: number;
  mode: ChapterActionMode;
  checked: boolean;
  busy: boolean;
  lifted: boolean;
  onCheckChange: (checked: boolean) => void;
  onRename: (nextName: string) => Promise<void>;
  onDelete: () => void;
  onKeyboardMove: (id: number, direction: -1 | 1) => void;
  onDragCommit: () => void;
  handleRef: (el: HTMLButtonElement | null) => void;
};

function ChapterRow({
  chapter,
  index,
  count,
  mode,
  checked,
  busy,
  lifted,
  onCheckChange,
  onRename,
  onDelete,
  onKeyboardMove,
  onDragCommit,
  handleRef,
}: ChapterRowProps) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  const [pressed, setPressed] = useState(false);
  const y = useMotionValue(0);

  useEffect(() => {
    if (!pressed) return;
    const release = () => setPressed(false);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [pressed]);

  const raised = dragging || lifted || pressed;

  return (
    <Reorder.Item
      value={chapter}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragTransition={settle}
      style={{ y }}
      animate={{ scale: raised && !reduced ? 1.015 : 1 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        if (reduced) y.jump(0);
        onDragCommit();
      }}
      transition={
        reduced
          ? { duration: 0 }
          : { ...motionTokens.spring.smooth, scale: motionTokens.spring.snappy }
      }
      className={styles.row}
      data-lifted={raised ? "true" : undefined}
    >
      {mode === "merge" ? (
        <Checkbox
          checked={checked}
          disabled={busy}
          onCheckedChange={(v) => onCheckChange(v === true)}
          aria-label={`选择章节 ${chapter.name}`}
        />
      ) : mode !== "delete" ? (
        <button
          ref={handleRef}
          type="button"
          className={styles.handle}
          disabled={busy}
          aria-label={`调整 ${chapter.name} 顺序，当前第 ${index + 1} 共 ${count} 个，可用上下方向键移动`}
          onPointerDown={(event) => {
            if (busy || event.button !== 0) return;
            setPressed(true);
            controls.start(event);
          }}
          onKeyDown={(event) => {
            if (busy) return;
            if (event.key === "ArrowUp" || event.key === "ArrowDown") {
              event.preventDefault();
              onKeyboardMove(chapter.id, event.key === "ArrowUp" ? -1 : 1);
            }
          }}
        >
          <GripVertical size={16} strokeWidth={1.75} aria-hidden={true} />
        </button>
      ) : null}

      <span className={styles.indexNum}>{index + 1}</span>

      <div className={styles.titleCell} title={chapter.name}>
        <InlineEdit
          as="span"
          variant="body"
          className={styles.inlineTitle}
          label={`重命名章节 ${chapter.name}`}
          value={chapter.name}
          validate={(next) => {
            const trimmed = next.trim();
            if (!trimmed) return "章节名称不能为空";
            if (trimmed.length > 100) return "名称不超过 100 字";
            return null;
          }}
          onSave={onRename}
        />
      </div>

      <span className={styles.qCount}>{chapter.questionCount} 题</span>

      {mode === "delete" && (
        <button
          type="button"
          className={styles.deleteBtn}
          disabled={busy || chapter.questionCount > 0}
          onClick={onDelete}
          aria-label={
            chapter.questionCount > 0
              ? `章节 ${chapter.name} 含 ${chapter.questionCount} 题，不可删除`
              : `删除章节 ${chapter.name}`
          }
          title={
            chapter.questionCount > 0
              ? `该章节仍有 ${chapter.questionCount} 题，请先合并`
              : "删除章节"
          }
        >
          <Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />
        </button>
      )}
    </Reorder.Item>
  );
}

export type ChapterPanelProps = {
  subject: SubjectOption;
  variant?: "card" | "plain";
  onChanged?: () => void;
  onClose?: () => void;
};

export function ChapterPanel({
  subject,
  variant = "card",
  onChanged,
  onClose,
}: ChapterPanelProps) {
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const [chapters, setChapters] = useState<CourseChapterItem[]>([]);
  const [loadedId, setLoadedId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [mode, setMode] = useState<ChapterActionMode>(null);
  const [newName, setNewName] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [mergeTargetId, setMergeTargetId] = useState<string>("");
  const [movedId, setMovedId] = useState<number | null>(null);

  const addInputRef = useRef<HTMLInputElement>(null);
  const serverOrderRef = useRef<CourseChapterItem[]>([]);
  const latestChaptersRef = useRef<CourseChapterItem[]>([]);
  const handlesRef = useRef(new Map<number, HTMLButtonElement>());

  const refreshChapters = useCallback(async (subjectId: number) => {
    try {
      const list = await requestSubjectChapters(subjectId);
      setLoadError(null);
      setChapters(list);
      serverOrderRef.current = list;
      latestChaptersRef.current = list;
      setLoadedId(subjectId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "加载课程章节失败");
      setLoadedId(subjectId);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    requestSubjectChapters(subject.id, controller.signal)
      .then((list) => {
        setLoadError(null);
        setChapters(list);
        serverOrderRef.current = list;
        latestChaptersRef.current = list;
        setLoadedId(subject.id);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        setLoadError(err instanceof Error ? err.message : "加载课程章节失败");
        setLoadedId(subject.id);
      });
    return () => controller.abort();
  }, [subject.id]);

  useEffect(() => {
    if (movedId == null) return;
    const handle = handlesRef.current.get(movedId);
    if (handle && document.activeElement !== handle) handle.focus();
    const timer = window.setTimeout(() => setMovedId(null), 260);
    return () => window.clearTimeout(timer);
  }, [movedId, chapters]);

  const loading = loadedId !== subject.id;

  const selectedChapters = useMemo(
    () => chapters.filter((c) => selectedIds.includes(c.id)),
    [chapters, selectedIds],
  );

  const resolvedTargetId = useMemo(() => {
    if (mergeTargetId && selectedChapters.some((c) => String(c.id) === mergeTargetId)) {
      return mergeTargetId;
    }
    return selectedChapters[0] ? String(selectedChapters[0].id) : "";
  }, [mergeTargetId, selectedChapters]);

  function toggleMode(target: Exclude<ChapterActionMode, null>) {
    setSelectedIds([]);
    setMergeTargetId("");
    setMode((prev) => {
      const next = prev === target ? null : target;
      if (next === "add") {
        window.setTimeout(() => addInputRef.current?.focus(), 80);
      }
      return next;
    });
  }

  async function persistOrder(nextList: CourseChapterItem[], prevList: CourseChapterItem[]) {
    const prevIds = prevList.map((c) => c.id).join(",");
    const nextIds = nextList.map((c) => c.id).join(",");
    if (prevIds === nextIds) return;

    try {
      const res = await fetch(`/api/subjects/${subject.id}/chapters/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chapterIds: nextList.map((c) => c.id) }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "保存章节顺序失败");
      }
      serverOrderRef.current = nextList;
      toast({ type: "success", title: "章节顺序已更新" });
      onChanged?.();
    } catch (err) {
      setChapters(prevList);
      latestChaptersRef.current = prevList;
      toast({
        type: "error",
        title: "保存章节顺序失败",
        description: err instanceof Error ? err.message : "请重试",
      });
    }
  }

  function handleReorder(nextList: CourseChapterItem[]) {
    setChapters(nextList);
    latestChaptersRef.current = nextList;
  }

  function handleKeyboardMove(id: number, direction: -1 | 1) {
    const prevList = chapters;
    const index = prevList.findIndex((c) => c.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= prevList.length) return;
    const nextList = [...prevList];
    [nextList[index], nextList[nextIndex]] = [nextList[nextIndex]!, nextList[index]!];
    setMovedId(id);
    setChapters(nextList);
    latestChaptersRef.current = nextList;
    void persistOrder(nextList, prevList);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${subject.id}/chapters`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "添加章节失败");
      }
      const next = [...chapters, json.data as CourseChapterItem];
      setChapters(next);
      serverOrderRef.current = next;
      latestChaptersRef.current = next;
      setNewName("");
      toast({ type: "success", title: `已添加章节「${json.data.name}」` });
      onChanged?.();
    } catch (err) {
      toast({
        type: "error",
        title: "添加章节失败",
        description: err instanceof Error ? err.message : "请重试",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRename(chapter: CourseChapterItem, nextName: string) {
    const trimmed = nextName.trim();
    if (trimmed === chapter.name) return;
    const res = await fetch(`/api/subjects/${subject.id}/chapters/${chapter.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      toast({
        type: "error",
        title: "重命名失败",
        description: json?.error?.message ?? "请重试",
      });
      throw new Error(json?.error?.message ?? "重命名失败");
    }
    const updated = json.data as CourseChapterItem;
    const next = chapters.map((c) => (c.id === chapter.id ? updated : c));
    setChapters(next);
    serverOrderRef.current = next;
    latestChaptersRef.current = next;
    toast({ type: "success", title: `已重命名为「${updated.name}」` });
    onChanged?.();
  }

  async function handleDelete(chapter: CourseChapterItem) {
    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${subject.id}/chapters/${chapter.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        if (res.status === 409) {
          void refreshChapters(subject.id);
        }
        throw new Error(json?.error?.message ?? "删除章节失败");
      }
      const next = chapters.filter((c) => c.id !== chapter.id);
      setChapters(next);
      serverOrderRef.current = next;
      latestChaptersRef.current = next;
      setSelectedIds((prev) => prev.filter((id) => id !== chapter.id));
      toast({ type: "success", title: `已删除章节「${chapter.name}」` });
      onChanged?.();
    } catch (err) {
      toast({
        type: "error",
        title: "删除章节失败",
        description: err instanceof Error ? err.message : "请重试",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmMerge() {
    if (selectedChapters.length < 2 || !resolvedTargetId) return;
    const targetIdNum = Number(resolvedTargetId);
    const sourceChapterIds = selectedChapters
      .map((c) => c.id)
      .filter((id) => id !== targetIdNum);
    if (sourceChapterIds.length === 0) return;

    setBusy(true);
    try {
      const res = await fetch(`/api/subjects/${subject.id}/chapters/merge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetChapterId: targetIdNum,
          sourceChapterIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "合并章节失败");
      }
      setMode(null);
      setSelectedIds([]);
      setMergeTargetId("");
      toast({
        type: "success",
        title: `已合并 ${json.data.mergedCount} 个章节至「${json.data.targetChapterName}」`,
      });
      await refreshChapters(subject.id);
      onChanged?.();
    } catch (err) {
      toast({
        type: "error",
        title: "合并章节失败",
        description: err instanceof Error ? err.message : "请重试",
      });
    } finally {
      setBusy(false);
    }
  }

  const isCard = variant === "card";

  return (
    <section
      className={isCard ? styles.panel : styles.panelPlain}
      aria-label={`${subject.name}课程章节`}
    >
      <div className={isCard ? styles.header : styles.headerPlain}>
        <div className={styles.headerTop}>
          <div className={styles.titleGroup}>
            <span
              className={styles.subjectDot}
              style={{ backgroundColor: subject.color }}
              aria-hidden="true"
            />
            <h2 className={styles.title}>{subject.name} · 章节</h2>
            {!loading && <span className={styles.countBadge}>{chapters.length}</span>}
          </div>

          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="收起课程章节"
            >
              <X size={16} strokeWidth={1.75} aria-hidden={true} />
            </Button>
          )}
        </div>

        <div className={styles.actionRow}>
          <ExpandingButtonGroup
            label="章节管理操作"
            size={isCard ? "sm" : "md"}
            defaultExpanded={mode ?? "add"}
            items={[
              {
                id: "add",
                label: "添加",
                icon: <Plus size={16} strokeWidth={1.75} aria-hidden={true} />,
                onSelect: () => toggleMode("add"),
              },
              {
                id: "merge",
                label: "合并",
                icon: <GitMerge size={16} strokeWidth={1.75} aria-hidden={true} />,
                disabled: chapters.length < 2,
                onSelect: () => toggleMode("merge"),
              },
              {
                id: "delete",
                label: "删除",
                icon: <Trash2 size={16} strokeWidth={1.75} aria-hidden={true} />,
                tone: "danger",
                disabled: chapters.length === 0,
                onSelect: () => toggleMode("delete"),
              },
            ]}
          />

          {mode !== null && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.modeExitBtn}
              disabled={busy}
              onClick={() => {
                setMode(null);
                setSelectedIds([]);
                setMergeTargetId("");
              }}
            >
              完成
            </Button>
          )}
        </div>
      </div>

      {/* 按需展开的添加章节栏 */}
      <AnimatePresence initial={false}>
        {mode === "add" && (
          <motion.div
            key="add-drawer"
            className={styles.addDrawerClip}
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
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <form
              onSubmit={handleAdd}
              className={isCard ? styles.addForm : styles.addFormPlain}
            >
              <div className={`${styles.addInputWrap} arcSrLabelField`}>
                <Input
                  ref={addInputRef}
                  label="新增章节名称"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setMode(null);
                    }
                  }}
                  placeholder="输入章节名后回车添加"
                  maxLength={100}
                  disabled={busy}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={busy || !newName.trim()}
                aria-label="确认添加章节"
              >
                添加
              </Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 合并 / 删除模式引导提示 */}
      <AnimatePresence initial={false}>
        {(mode === "merge" || mode === "delete") && (
          <motion.div
            key={`mode-hint-${mode}`}
            className={styles.addDrawerClip}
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
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <div className={isCard ? styles.modeHintBar : styles.modeHintBarPlain}>
              <span>
                {mode === "merge"
                  ? "勾选 2 个及以上章节后选择保留目标合并"
                  : "仅可删除 0 题章节，含题章节需先合并"}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {loadError && (
        <div className={isCard ? styles.feedbackWrap : styles.feedbackWrapPlain}>
          <Alert tone="danger" title="章节加载失败" onDismiss={() => setLoadError(null)}>
            {loadError}
          </Alert>
          <div className={styles.retryRow}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void refreshChapters(subject.id)}
            >
              重新加载
            </Button>
          </div>
        </div>
      )}

      <div className={styles.body}>
        {loading ? (
          <div className={isCard ? styles.loadingBox : undefined}>
            <Skeleton lines={4} label="正在加载课程章节" />
          </div>
        ) : chapters.length === 0 ? (
          <EmptyState
            icon={<BookOpen size={20} strokeWidth={1.75} aria-hidden={true} />}
            title="暂无课程章节"
            description="点击上方「添加」创建首个课程章节。"
            action={
              mode !== "add" ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => toggleMode("add")}>
                  添加章节
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ScrollArea maxHeight={isCard ? "54dvh" : "45dvh"} label="章节列表">
            <Reorder.Group
              axis="y"
              values={chapters}
              onReorder={handleReorder}
              className={isCard ? styles.list : styles.listPlain}
              aria-label={`${subject.name} 章节顺序`}
            >
              {chapters.map((ch, idx) => (
                <ChapterRow
                  key={ch.id}
                  chapter={ch}
                  index={idx}
                  count={chapters.length}
                  mode={mode}
                  checked={selectedIds.includes(ch.id)}
                  busy={busy}
                  lifted={movedId === ch.id}
                  onCheckChange={(checked) => {
                    setSelectedIds((prev) =>
                      checked ? [...prev, ch.id] : prev.filter((id) => id !== ch.id),
                    );
                  }}
                  onRename={(next) => handleRename(ch, next)}
                  onDelete={() => void handleDelete(ch)}
                  onKeyboardMove={handleKeyboardMove}
                  onDragCommit={() => {
                    void persistOrder(latestChaptersRef.current, serverOrderRef.current);
                  }}
                  handleRef={(el) => {
                    if (el) handlesRef.current.set(ch.id, el);
                    else handlesRef.current.delete(ch.id);
                  }}
                />
              ))}
            </Reorder.Group>
          </ScrollArea>
        )}
      </div>

      <AnimatePresence initial={false}>
        {mode === "merge" && selectedChapters.length >= 2 && (
          <motion.div
            key="merge-bar"
            className={isCard ? styles.mergeBar : styles.mergeBarPlain}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              reduced
                ? { opacity: 0, transition: { duration: 0 } }
                : {
                    opacity: 0,
                    y: 6,
                    transition: {
                      duration: motionTokens.duration.exit,
                      ease: [...motionTokens.ease.exit],
                    },
                  }
            }
            transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
          >
            <div className={styles.mergeMeta}>
              <span>已选 {selectedChapters.length} 个章节，选定保留目标后合并</span>
            </div>
            <Select
              label="合并目标章节"
              value={resolvedTargetId}
              onValueChange={setMergeTargetId}
              disabled={busy}
              options={selectedChapters.map((c) => ({
                value: String(c.id),
                label: `${c.name}（${c.questionCount} 题）`,
              }))}
            />
            <div className={styles.mergeActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setSelectedIds([]);
                  setMode(null);
                }}
              >
                取消
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={busy}
                onClick={() => void handleConfirmMerge()}
              >
                确认合并
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
