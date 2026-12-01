"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Tags,
  Trash2,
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
import {
  QuestionFormDialog,
  type EditableQuestion,
} from "@/components/teacher/banks/question-form-dialog";
import { ImportQuestionsDialog } from "@/components/teacher/banks/import-questions-dialog";
import { CourseChaptersDialog } from "@/components/teacher/banks/course-chapters-dialog";
import {
  QUESTION_TYPES,
  DIFFICULTIES,
  QUESTION_TYPE_LABELS,
  DIFFICULTY_LABELS,
  answerSummary,
  type Diff,
} from "@/lib/question";

const DIFF_VARIANT: Record<Diff, "success" | "warning" | "danger"> = {
  EASY: "success",
  MEDIUM: "warning",
  HARD: "danger",
};

type FacetBucket = { value: string; count: number };

export function QuestionList({
  bankId,
  isOwner,
  initialSaved,
  ownerName,
  bankSubjectId,
  bankSubjectName,
  bankSubjectColor,
  courseChapters,
  questions,
  units,
  knowledgePoints,
  filterQuery,
  filterType,
  filterDifficulty,
  filterUnit,
  filterKnowledgePoint,
}: {
  bankId: number;
  isOwner: boolean;
  initialSaved: boolean;
  ownerName: string;
  bankSubjectId?: number | null;
  bankSubjectName?: string | null;
  bankSubjectColor?: string | null;
  courseChapters?: { id: number; name: string }[];
  questions: EditableQuestion[];
  units: FacetBucket[];
  knowledgePoints: FacetBucket[];
  filterQuery: string;
  filterType: string;
  filterDifficulty: string;
  filterUnit: string;
  filterKnowledgePoint: string;
}) {
  const router = useRouter();
  const [queryInput, setQueryInput] = useState(filterQuery);
  const [saved, setSaved] = useState(initialSaved);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EditableQuestion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EditableQuestion | null>(null);

  // 批量操作
  const [rawSelectedIds, setSelectedIds] = useState<number[]>([]);
  const selectedIds = useMemo(() => {
    const valid = new Set(questions.map((q) => q.id));
    return rawSelectedIds.filter((id) => valid.has(id));
  }, [questions, rawSelectedIds]);
  const [batchMetaOpen, setBatchMetaOpen] = useState(false);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);
  const [batchUnitMode, setBatchUnitMode] = useState<"keep" | "set" | "clear">("keep");
  const [batchUnitValue, setBatchUnitValue] = useState("");
  const [batchKpMode, setBatchKpMode] = useState<"keep" | "set" | "clear">("keep");
  const [batchKpValue, setBatchKpValue] = useState("");
  const [batchDifficulty, setBatchDifficulty] = useState<"" | Diff>("");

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
        setQueryInput("");
        navigate({ q: "" });
        searchRef.current?.blur();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterType, filterDifficulty, filterUnit, filterKnowledgePoint]);

  function navigate(overrides: {
    q?: string;
    type?: string;
    difficulty?: string;
    unit?: string;
    knowledgePoint?: string;
  }) {
    const sp = new URLSearchParams();
    const nextQ = overrides.q ?? filterQuery;
    const nextType = overrides.type ?? filterType;
    const nextDiff = overrides.difficulty ?? filterDifficulty;
    const nextUnit = overrides.unit ?? filterUnit;
    const nextKp = overrides.knowledgePoint ?? filterKnowledgePoint;
    if (nextQ) sp.set("q", nextQ);
    if (nextType) sp.set("type", nextType);
    if (nextDiff) sp.set("difficulty", nextDiff);
    if (nextUnit) sp.set("unit", nextUnit);
    if (nextKp) sp.set("knowledgePoint", nextKp);
    const qs = sp.toString();
    router.push(`/teacher/banks/${bankId}${qs ? `?${qs}` : ""}`);
  }

  const allOnPageSelected =
    questions.length > 0 && questions.every((q) => selectedIds.includes(q.id));

  async function toggleSave() {
    setBusy(true);
    try {
      const res = await fetch(`/api/banks/${bankId}/save`, {
        method: saved ? "DELETE" : "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      setSaved(!saved);
      toast.success(!saved ? "已收藏引用至「我的题库」" : "已取消收藏");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function copyToMine() {
    setBusy(true);
    try {
      const res = await fetch(`/api/banks/${bankId}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      toast.success("已复制为个人私有副本，可在需要时手动设为系部共享，正打开…");
      router.push(`/teacher/banks/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "复制失败");
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/questions/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success("题目已删除");
      setDeleteTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  async function submitBatchMeta() {
    const payload: Record<string, unknown> = {
      action: "updateMeta",
      questionIds: selectedIds,
    };
    if (batchUnitMode === "set") payload.unit = batchUnitValue.trim() || null;
    if (batchUnitMode === "clear") payload.unit = null;
    if (batchKpMode === "set") payload.knowledgePoint = batchKpValue.trim() || null;
    if (batchKpMode === "clear") payload.knowledgePoint = null;
    if (batchDifficulty) payload.difficulty = batchDifficulty;

    if (
      payload.unit === undefined &&
      payload.knowledgePoint === undefined &&
      payload.difficulty === undefined
    ) {
      toast.error("请至少选择一项需要修改的维度或难度");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch(`/api/banks/${bankId}/questions/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "批量修改失败");
      toast.success(`已更新 ${json.data.affected} 道题目`);
      setBatchMetaOpen(false);
      setSelectedIds([]);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "批量修改失败");
    } finally {
      setBusy(false);
    }
  }

  async function confirmBatchDelete() {
    setBusy(true);
    try {
      const res = await fetch(`/api/banks/${bankId}/questions/batch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", questionIds: selectedIds }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "批量删除失败");
      toast.success(`已删除 ${json.data.affected} 道题目`);
      setBatchDeleteOpen(false);
      setSelectedIds([]);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "批量删除失败");
    } finally {
      setBusy(false);
    }
  }

  const selectCls =
    "h-9 max-w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15";

  return (
    <div className="flex flex-col gap-4">
      {!isOwner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/25 bg-primary-container/50 px-5 py-3.5 text-sm">
          <div>
            <strong className="text-on-surface">系部共享只读视图</strong>
            <span className="ml-2 text-on-surface-variant">
              来自 {ownerName} · 收藏后可直接用于组卷，或复制为个人可编辑副本
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant={saved ? "outline" : "default"} size="sm" disabled={busy} onClick={toggleSave}>
              {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
              {saved ? "已收藏" : "收藏引用"}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={copyToMine}>
              <Copy className="size-4" />
              复制为我的副本
            </Button>
          </div>
        </div>
      )}

      {/* 工具栏：题干搜索 + 四维过滤 + 写操作 */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigate({ q: queryInput.trim() });
            }}
            className="flex w-full min-w-0 flex-1 items-center gap-2 sm:w-auto sm:min-w-[240px] sm:max-w-md"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
              <Input
                ref={searchRef}
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="搜索题干关键词 / 单元 / 知识点（/ 聚焦）"
                className="pl-9 pr-8"
              />
              {queryInput && (
                <button
                  type="button"
                  aria-label="清空"
                  onClick={() => {
                    setQueryInput("");
                    navigate({ q: "" });
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <Button type="submit" variant="outline" size="sm">
              搜索
            </Button>
          </form>

          {(isOwner || (bankSubjectId != null && bankSubjectName)) && (
            <div className="flex flex-wrap items-center gap-2">
              {bankSubjectId != null && bankSubjectName && (
                <CourseChaptersDialog
                  subjects={[
                    {
                      id: bankSubjectId,
                      name: bankSubjectName,
                      color: bankSubjectColor ?? undefined,
                    },
                  ]}
                  defaultSubjectId={bankSubjectId}
                  onChanged={() => router.refresh()}
                />
              )}
              {isOwner && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        const res = await fetch(`/api/banks/${bankId}/questions/template`);
                        if (!res.ok) {
                          toast.error("模板下载失败");
                          return;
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
                      } catch {
                        toast.error("模板下载失败");
                      }
                    }}
                  >
                    <Download className="size-4" />
                    下载模板
                  </Button>
                  <ImportQuestionsDialog bankId={bankId} />
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditing(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus className="size-4" />
                    新建题目
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterType}
            onChange={(e) => navigate({ type: e.target.value })}
            className={selectCls}
            aria-label="按题型过滤"
          >
            <option value="">全部题型</option>
            {QUESTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {QUESTION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <select
            value={filterDifficulty}
            onChange={(e) => navigate({ difficulty: e.target.value })}
            className={selectCls}
            aria-label="按难度过滤"
          >
            <option value="">全部难度</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>

          <select
            value={filterUnit}
            onChange={(e) => navigate({ unit: e.target.value })}
            className={selectCls}
            aria-label="按单元过滤"
          >
            <option value="">全部单元</option>
            {units.map((u) => (
              <option key={u.value || "__EMPTY__"} value={u.value || "__EMPTY__"}>
                {u.value || "未标注单元"} ({u.count})
              </option>
            ))}
          </select>

          <select
            value={filterKnowledgePoint}
            onChange={(e) => navigate({ knowledgePoint: e.target.value })}
            className={selectCls}
            aria-label="按知识点过滤"
          >
            <option value="">全部知识点</option>
            {knowledgePoints.map((kp) => (
              <option key={kp.value || "__EMPTY__"} value={kp.value || "__EMPTY__"}>
                {kp.value || "未标注知识点"} ({kp.count})
              </option>
            ))}
          </select>

          {isOwner && questions.length > 0 && (
            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant px-3 py-1.5 text-xs font-medium text-on-surface">
              <Checkbox
                checked={allOnPageSelected}
                onChange={(e) =>
                  setSelectedIds(e.target.checked ? questions.map((q) => q.id) : [])
                }
              />
              全选本页 ({questions.length})
            </label>
          )}
        </div>
      </div>

      {questions.length === 0 ? (
        <Card className="px-6 py-14 text-center text-sm text-on-surface-variant">
          {filterQuery || filterType || filterDifficulty || filterUnit || filterKnowledgePoint
            ? "没有符合筛选条件的题目"
            : isOwner
              ? "题库还没有题目，点击「新建题目」或导入 Excel 开始添加"
              : "该题库暂无题目"}
        </Card>
      ) : (
        <div className="flex flex-col gap-3 pb-16">
          {questions.map((q) => {
            const checked = selectedIds.includes(q.id);
            return (
              <Card key={q.id} className="flex items-start justify-between gap-4 p-5">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  {isOwner && (
                    <Checkbox
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds((prev) => [...prev, q.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== q.id));
                      }}
                      className="mt-1"
                      aria-label={`选择题目 ${q.id}`}
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="primary">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                      <Badge variant={DIFF_VARIANT[q.difficulty]}>
                        {DIFFICULTY_LABELS[q.difficulty]}
                      </Badge>
                      {q.unit && <Badge variant="neutral">单元：{q.unit}</Badge>}
                      {q.knowledgePoint && (
                        <Badge variant="neutral">知识点：{q.knowledgePoint}</Badge>
                      )}
                    </div>
                    <p className="font-medium text-on-surface">{q.stem}</p>

                    {(q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") && q.options && (
                      <div className="flex flex-col gap-1">
                        {q.options.map((o) => {
                          const correct = (q.answer as string[]).includes(o.key);
                          return (
                            <span
                              key={o.key}
                              className={`flex items-center gap-1.5 text-sm ${
                                correct ? "font-medium text-success" : "text-on-surface-variant"
                              }`}
                            >
                              <span className="inline-flex w-4">
                                {correct ? <Check className="size-4" /> : null}
                              </span>
                              {o.key}. {o.text}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {(q.type === "TRUE_FALSE" || q.type === "FILL_BLANK") && (
                      <p className="text-sm text-on-surface-variant">
                        正确答案：
                        <span className="font-medium text-success">
                          {answerSummary(q.type, q.options, q.answer)}
                        </span>
                      </p>
                    )}

                    {q.analysis && (
                      <p className="text-xs text-on-surface-variant">解析：{q.analysis}</p>
                    )}
                  </div>
                </div>

                {isOwner && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        className="shrink-0 rounded-lg p-1.5 text-on-surface-variant outline-none transition hover:bg-surface-container-low focus-visible:ring-2 focus-visible:ring-primary/40"
                        aria-label="题目操作"
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditing(q);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="size-4" />
                        编辑
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleteTarget(q)}>
                        <Trash2 className="size-4" />
                        删除
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* 底部浮动批量操作栏 */}
      {isOwner && selectedIds.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-outline-variant bg-surface-container-lowest/95 px-4 py-3 shadow-xl backdrop-blur-md sm:w-auto sm:justify-start sm:gap-3 sm:px-5">
          <span className="text-sm font-medium text-on-surface">
            已选 <strong className="text-primary">{selectedIds.length}</strong> 题
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setBatchUnitMode("keep");
              setBatchUnitValue("");
              setBatchKpMode("keep");
              setBatchKpValue("");
              setBatchDifficulty("");
              setBatchMetaOpen(true);
            }}
          >
            <Tags className="size-4" />
            批量改单元 / 知识点 / 难度
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setBatchDeleteOpen(true)}>
            <Trash2 className="size-4" />
            批量删除
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
            取消选择
          </Button>
        </div>
      )}

      {isOwner && (
        <>
          <QuestionFormDialog
            key={formOpen ? `open-${editing?.id ?? "new"}` : "closed"}
            bankId={bankId}
            question={editing}
            courseChapters={courseChapters}
            open={formOpen}
            onOpenChange={setFormOpen}
          />

          <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认删除题目？</AlertDialogTitle>
                <AlertDialogDescription>
                  删除后不可恢复；已组卷的试卷快照不受影响。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    handleDelete();
                  }}
                  disabled={busy}
                >
                  {busy ? "删除中…" : "确认删除"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {/* 批量修改元数据弹窗 */}
          <Dialog open={batchMetaOpen} onOpenChange={setBatchMetaOpen}>
            <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>批量修改题目维度（{selectedIds.length} 题）</DialogTitle>
                <DialogDescription>选择保持不变、统一设置新值或清空对应维度。</DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label>所属章节 / 单元</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select
                      value={batchUnitMode}
                      onChange={(e) => setBatchUnitMode(e.target.value as "keep" | "set" | "clear")}
                      className="w-full sm:w-36"
                    >
                      <option value="keep">保持不变</option>
                      <option value="set">统一设为</option>
                      <option value="clear">清空章节</option>
                    </Select>
                    {batchUnitMode === "set" && (
                      <>
                        <Input
                          value={batchUnitValue}
                          onChange={(e) => setBatchUnitValue(e.target.value)}
                          list={
                            courseChapters && courseChapters.length > 0
                              ? "batch-unit-chapters"
                              : undefined
                          }
                          placeholder="选择或输入章节名称"
                          maxLength={100}
                        />
                        {courseChapters && courseChapters.length > 0 && (
                          <datalist id="batch-unit-chapters">
                            {courseChapters.map((ch) => (
                              <option key={ch.id} value={ch.name} />
                            ))}
                          </datalist>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>知识点</Label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Select
                      value={batchKpMode}
                      onChange={(e) => setBatchKpMode(e.target.value as "keep" | "set" | "clear")}
                      className="w-full sm:w-36"
                    >
                      <option value="keep">保持不变</option>
                      <option value="set">统一设为</option>
                      <option value="clear">清空知识点</option>
                    </Select>
                    {batchKpMode === "set" && (
                      <Input
                        value={batchKpValue}
                        onChange={(e) => setBatchKpValue(e.target.value)}
                        placeholder="输入知识点名称"
                        maxLength={100}
                      />
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label>题目难度</Label>
                  <Select
                    value={batchDifficulty}
                    onChange={(e) => setBatchDifficulty(e.target.value as "" | Diff)}
                  >
                    <option value="">保持不变</option>
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {DIFFICULTY_LABELS[d]}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setBatchMetaOpen(false)}>
                  取消
                </Button>
                <Button type="button" disabled={busy} onClick={submitBatchMeta}>
                  {busy ? "应用中…" : "确认修改"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* 批量删除确认 */}
          <AlertDialog open={batchDeleteOpen} onOpenChange={setBatchDeleteOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>确认批量删除 {selectedIds.length} 道题目？</AlertDialogTitle>
                <AlertDialogDescription>
                  删除后不可恢复；已生成考试的题目快照不受影响。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
                <AlertDialogAction
                  disabled={busy}
                  onClick={(e) => {
                    e.preventDefault();
                    confirmBatchDelete();
                  }}
                >
                  {busy ? "删除中…" : "确认删除"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}
