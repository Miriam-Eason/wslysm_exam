"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Copy,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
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
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { SubjectCombobox, type SubjectOption } from "@/components/teacher/subject-combobox";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import { cn } from "@/lib/utils";

export type PaperQuestionItem = {
  id?: number; // existing PaperQuestion id
  questionId?: number; // newly added Question id
  sourceId: number | null;
  sourceBankId: number | null;
  sourceBankName: string | null;
  order: number;
  score: number;
  type: QType;
  stem: string;
  analysis: string | null;
};

export type PaperDetailData = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  visibility: "PRIVATE" | "DEPARTMENT";
  isOwner: boolean;
  isSaved: boolean;
  ownerName: string;
  publishedCount: number;
  blueprintBankIds: number[];
  questions: PaperQuestionItem[];
};

type SearchBankOption = { id: number; name: string; subject: string | null; questionCount: number };
type BankQuestionCandidate = {
  id: number;
  type: QType;
  stem: string;
  unit: string | null;
  knowledgePoint: string | null;
  analysis: string | null;
};

export function PaperDetailClient({
  paper: initialPaper,
  subjects,
  readableBanks,
}: {
  paper: PaperDetailData;
  subjects: SubjectOption[];
  readableBanks: SearchBankOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState(initialPaper.name);
  const [description, setDescription] = useState(initialPaper.description ?? "");
  const [subjectId, setSubjectId] = useState<number | null>(initialPaper.subjectId);
  const [subjectName, setSubjectName] = useState(initialPaper.subject ?? "");
  const [visibility, setVisibility] = useState<"PRIVATE" | "DEPARTMENT">(initialPaper.visibility);
  const [questions, setQuestions] = useState<PaperQuestionItem[]>(initialPaper.questions);
  const [saved, setSaved] = useState(initialPaper.isSaved);
  const [dirty, setDirty] = useState(false);

  const [busy, setBusy] = useState(false);
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);

  // 从题库检索补题弹窗
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [pickBankId, setPickBankId] = useState<number>(readableBanks[0]?.id ?? 0);
  const [pickQuery, setPickQuery] = useState("");
  const [pickResults, setPickResults] = useState<BankQuestionCandidate[]>([]);
  const [pickLoading, setPickLoading] = useState(false);

  const totalScore =
    Math.round(questions.reduce((s, q) => s + q.score, 0) * 100) / 100;

  function moveQuestion(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= questions.length) return;
    const copy = questions.slice();
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setQuestions(copy.map((q, i) => ({ ...q, order: i + 1 })));
    setDirty(true);
  }

  function updateScore(idx: number, val: number) {
    if (!Number.isFinite(val) || val < 0.5) return;
    const copy = questions.slice();
    copy[idx] = { ...copy[idx], score: val };
    setQuestions(copy);
    setDirty(true);
  }

  function removeQuestion(idx: number) {
    if (questions.length <= 1) {
      toast.error("试卷至少保留 1 道题目");
      return;
    }
    setQuestions(
      questions.filter((_, i) => i !== idx).map((q, i) => ({ ...q, order: i + 1 })),
    );
    setDirty(true);
  }

  async function replaceOne(idx: number) {
    const item = questions[idx];
    if (!item) return;
    const poolBankIds =
      initialPaper.blueprintBankIds.length > 0
        ? initialPaper.blueprintBankIds
        : item.sourceBankId
          ? [item.sourceBankId]
          : readableBanks.map((b) => b.id);

    if (poolBankIds.length === 0) {
      toast.error("暂无可用于换题的来源题库");
      return;
    }

    setReplacingIdx(idx);
    try {
      const excludeIds = questions
        .map((q) => q.questionId ?? q.sourceId)
        .filter((id): id is number => id != null);

      const res = await fetch("/api/compose/replace-one", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankIds: poolBankIds,
          rule: {
            unit: null,
            knowledgePoint: null,
            type: item.type,
            difficulty: null,
            count: 1,
            score: item.score,
          },
          excludeQuestionIds: excludeIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "换题失败");

      const copy = questions.slice();
      copy[idx] = {
        questionId: json.data.questionId,
        sourceId: json.data.questionId,
        sourceBankId: json.data.bankId,
        sourceBankName: json.data.bankName,
        order: item.order,
        score: item.score,
        type: json.data.type,
        stem: json.data.stem,
        analysis: null,
      };
      setQuestions(copy);
      setDirty(true);
      toast.success(`第 ${idx + 1} 题已替换为新题（记得点击保存）`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "换题失败");
    } finally {
      setReplacingIdx(null);
    }
  }

  async function searchBankQuestions(bankId = pickBankId, q = pickQuery) {
    if (!bankId) return;
    setPickLoading(true);
    try {
      const sp = new URLSearchParams({ pageSize: "20" });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/banks/${bankId}/questions?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "查询失败");
      setPickResults(json.data.items);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询失败");
    } finally {
      setPickLoading(false);
    }
  }

  function appendPickedQuestion(q: BankQuestionCandidate) {
    const bankName = readableBanks.find((b) => b.id === pickBankId)?.name ?? null;
    setQuestions((prev) => [
      ...prev,
      {
        questionId: q.id,
        sourceId: q.id,
        sourceBankId: pickBankId,
        sourceBankName: bankName,
        order: prev.length + 1,
        score: 2,
        type: q.type,
        stem: q.stem,
        analysis: q.analysis,
      },
    ]);
    setDirty(true);
    toast.success("已追加至试卷末尾");
  }

  async function saveChanges() {
    if (!name.trim()) {
      toast.error("试卷名称不能为空");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/papers/${initialPaper.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          subjectId,
          subjectName: subjectName.trim() || null,
          visibility,
          questions: questions.map((q) => ({
            ...(q.id ? { id: q.id } : { questionId: q.questionId! }),
            score: q.score,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      if (Array.isArray(json.data?.questions)) {
        setQuestions(
          (
            json.data.questions as Array<{
              id: number;
              sourceId: number | null;
              sourceBankId: number | null;
              sourceBankName: string | null;
              order: number;
              score: number;
              type: QType;
              stem: string;
              analysis: string | null;
            }>
          ).map((q) => ({
            id: q.id,
            questionId: q.sourceId ?? undefined,
            sourceId: q.sourceId,
            sourceBankId: q.sourceBankId,
            sourceBankName: q.sourceBankName,
            order: q.order,
            score: q.score,
            type: q.type,
            stem: q.stem,
            analysis: q.analysis,
          })),
        );
      }
      toast.success("试卷编排已保存");
      setDirty(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function toggleSave() {
    setBusy(true);
    try {
      const res = await fetch(`/api/papers/${initialPaper.id}/save`, {
        method: saved ? "DELETE" : "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      setSaved(!saved);
      toast.success(!saved ? "已收藏至「我的试卷」" : "已取消收藏");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function copyPaper() {
    setBusy(true);
    try {
      const res = await fetch(`/api/papers/${initialPaper.id}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "复制失败");
      toast.success("已复制为个人私有副本，可在需要时手动设为系部共享，正打开…");
      router.push(`/teacher/papers/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "复制失败");
      setBusy(false);
    }
  }

  const existingSourceIds = new Set(
    questions.map((q) => q.questionId ?? q.sourceId).filter((id): id is number => id != null),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/teacher/papers"
          className="mb-2 inline-flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          返回试卷管理
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-on-surface">{name}</h1>
              <Badge variant={visibility === "DEPARTMENT" ? "primary" : "neutral"}>
                {visibility === "DEPARTMENT" ? "系部共享" : "私有"}
              </Badge>
              {!initialPaper.isOwner && (
                <Badge variant="primary">来自 {initialPaper.ownerName}（只读）</Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-on-surface-variant">
              共 {questions.length} 题 · 总分 {totalScore} 分 · 已关联发布 {initialPaper.publishedCount} 场考试
              （修改本试卷仅影响新发布考试，不影响历史已发布考试快照）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/teacher/exams/new?paperId=${initialPaper.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-medium text-on-primary hover:bg-primary/90"
            >
              <Send className="size-4" />
              发布考试
            </Link>
            <Button variant="outline" size="sm" disabled={busy} onClick={copyPaper}>
              <Copy className="size-4" />
              复制为新试卷
            </Button>
            {!initialPaper.isOwner && (
              <Button variant={saved ? "outline" : "secondary"} size="sm" disabled={busy} onClick={toggleSave}>
                {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                {saved ? "已收藏" : "收藏引用"}
              </Button>
            )}
            {initialPaper.isOwner && (
              <Button size="sm" disabled={busy || !dirty} onClick={saveChanges}>
                <Save className="size-4" />
                {busy ? "保存中…" : dirty ? "保存编排修改" : "已保存"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {initialPaper.isOwner && (
        <Card className="p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>试卷名称</Label>
              <Input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>所属科目</Label>
              <SubjectCombobox
                subjects={subjects}
                valueName={subjectName}
                selectedId={subjectId}
                onChange={(next) => {
                  setSubjectId(next.subjectId);
                  setSubjectName(next.subjectName);
                  setDirty(true);
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>说明（可选）</Label>
              <Textarea
                value={description}
                rows={2}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setDirty(true);
                }}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>共享可见性</Label>
              <button
                type="button"
                onClick={() => {
                  setVisibility((v) => (v === "DEPARTMENT" ? "PRIVATE" : "DEPARTMENT"));
                  setDirty(true);
                }}
                className={cn(
                  "flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition",
                  visibility === "DEPARTMENT"
                    ? "border-primary bg-primary-container/50 text-primary"
                    : "border-outline-variant text-on-surface",
                )}
              >
                {visibility === "DEPARTMENT" ? (
                  <Globe className="size-4" />
                ) : (
                  <Lock className="size-4" />
                )}
                {visibility === "DEPARTMENT" ? "本系部共享（只读）" : "仅自己私有"}
              </button>
            </div>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 px-5 py-3.5">
          <h2 className="text-base font-semibold text-on-surface">试卷题目编排</h2>
          {initialPaper.isOwner && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={readableBanks.length === 0}
              onClick={() => {
                setAddModalOpen(true);
                if (readableBanks[0]?.id) {
                  searchBankQuestions(readableBanks[0].id, "");
                }
              }}
            >
              <Plus className="size-4" />
              从题库检索补题
            </Button>
          )}
        </div>

        <div className="divide-y divide-outline-variant/50">
          {questions.map((q, idx) => (
            <div key={`${q.id ?? "new"}-${idx}`} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-container text-xs font-bold text-on-surface-variant">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="primary">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                    {q.sourceBankName && <Badge variant="neutral">来源：{q.sourceBankName}</Badge>}
                    {!initialPaper.isOwner && <Badge variant="neutral">{q.score} 分</Badge>}
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-on-surface">{q.stem}</p>
                </div>
              </div>

              {initialPaper.isOwner && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center gap-1 text-xs">
                    <Input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={q.score}
                      onChange={(e) => updateScore(idx, Number(e.target.value))}
                      className="h-8 w-16 text-xs tabular-nums"
                    />
                    <span className="text-on-surface-variant">分</span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={idx === 0}
                    onClick={() => moveQuestion(idx, -1)}
                    aria-label="上移"
                  >
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={idx === questions.length - 1}
                    onClick={() => moveQuestion(idx, 1)}
                    aria-label="下移"
                  >
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={replacingIdx === idx}
                    onClick={() => replaceOne(idx)}
                  >
                    <RefreshCw className={`size-3.5 ${replacingIdx === idx ? "animate-spin" : ""}`} />
                    换一题
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeQuestion(idx)}
                    aria-label="移除题目"
                  >
                    <Trash2 className="size-4 text-danger" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* 从题库检索补题弹窗 */}
      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>从题库检索补题</DialogTitle>
            <DialogDescription>选择题库并搜索题干关键词，点击加入试卷末尾。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Select
                value={String(pickBankId)}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setPickBankId(id);
                  searchBankQuestions(id, pickQuery);
                }}
                className="flex-1 min-w-[180px]"
              >
                {readableBanks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}（{b.questionCount} 题）
                  </option>
                ))}
              </Select>
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
                <Input
                  value={pickQuery}
                  onChange={(e) => setPickQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      searchBankQuestions();
                    }
                  }}
                  placeholder="输入关键词按回车搜索"
                  className="pl-9"
                />
              </div>
              <Button type="button" variant="outline" onClick={() => searchBankQuestions()}>
                搜索
              </Button>
            </div>

            <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
              {pickLoading ? (
                <p className="py-8 text-center text-sm text-on-surface-variant">检索中…</p>
              ) : pickResults.length === 0 ? (
                <p className="py-8 text-center text-sm text-on-surface-variant">暂无匹配题目</p>
              ) : (
                pickResults.map((q) => {
                  const added = existingSourceIds.has(q.id);
                  return (
                    <div
                      key={q.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-outline-variant/60 p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <Badge variant="primary">{QUESTION_TYPE_LABELS[q.type]}</Badge>
                          {q.unit && <span className="text-on-surface-variant">{q.unit}</span>}
                        </div>
                        <p className="mt-1 text-on-surface">{q.stem}</p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={added ? "outline" : "default"}
                        disabled={added}
                        onClick={() => appendPickedQuestion(q)}
                      >
                        {added ? "已在卷中" : "加入"}
                      </Button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
