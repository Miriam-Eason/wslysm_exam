"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Archive,
  ArrowLeft,
  BarChart3,
  ChevronDown,
  Clock,
  Copy,
  ListOrdered,
  Lock,
  Pencil,
  RotateCcw,
  Shuffle,
  Trash2,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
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
import { SubjectCombobox, type SubjectOption } from "@/components/teacher/subject-combobox";
import { cn } from "@/lib/utils";

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "单选",
  MULTIPLE_CHOICE: "多选",
  TRUE_FALSE: "判断",
  FILL_BLANK: "填空",
};

type ClassInfo = { id: number; name: string };

type Question = {
  id: number;
  order: number;
  score: number;
  type: string;
  stem: string;
  options: unknown;
  answer: unknown;
  analysis: string | null;
  sourceId: number | null;
  sourceBankName: string | null;
};

type Exam = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subject: string | null;
  paperId: number | null;
  paperName: string | null;
  allowRepeat: boolean;
  repeatLimit: number | null;
  deadline: string | null;
  timeLimitSec: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  attemptCount: number;
  classes: ClassInfo[];
  lockedClassIds: number[];
  questions: Question[];
  createdAt: string;
  deletedAt: string | null;
};

export function ExamDetail({
  exam: initial,
  allClasses,
  subjects,
}: {
  exam: Exam;
  allClasses: ClassInfo[];
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const [exam, setExam] = useState(initial);
  const [questions, setQuestions] = useState(initial.questions);
  const [questionsOpen, setQuestionsOpen] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [deleteExamOpen, setDeleteExamOpen] = useState(false);
  const [deleteQTarget, setDeleteQTarget] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);

  const isArchived = !!exam.deletedAt;
  const hasAttempts = exam.attemptCount > 0;

  // 编辑弹窗状态
  const toLocalParts = (iso: string | null) => {
    if (!iso) return { date: "", time: "23:59" };
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { date: "", time: "23:59" };
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    };
  };
  const initDl = toLocalParts(exam.deadline);
  const [editName, setEditName] = useState(exam.name);
  const [editType, setEditType] = useState<"EXAM" | "PRACTICE">(exam.type);
  const [editSubjectId, setEditSubjectId] = useState<number | null>(exam.subjectId);
  const [editSubjectName, setEditSubjectName] = useState(exam.subject ?? "");
  const [editClassIds, setEditClassIds] = useState<number[]>(exam.classes.map((c) => c.id));
  const [editDeadlineDate, setEditDeadlineDate] = useState(initDl.date);
  const [editDeadlineTime, setEditDeadlineTime] = useState(initDl.time);
  const [editTimeLimitMin, setEditTimeLimitMin] = useState(
    exam.timeLimitSec ? String(Math.floor(exam.timeLimitSec / 60)) : "",
  );
  const [editAllowRepeat, setEditAllowRepeat] = useState(exam.allowRepeat);
  const [editRepeatLimit, setEditRepeatLimit] = useState(exam.repeatLimit?.toString() ?? "");
  const [editShuffleQ, setEditShuffleQ] = useState(exam.shuffleQuestions);
  const [editShuffleO, setEditShuffleO] = useState(exam.shuffleOptions);

  // 复制考试弹窗状态
  const [copyName, setCopyName] = useState(`${exam.name}（副本）`);
  const [copyClassIds, setCopyClassIds] = useState<number[]>(exam.classes.map((c) => c.id));
  const [copyDeadline, setCopyDeadline] = useState("");

  function openEdit() {
    const dl = toLocalParts(exam.deadline);
    setEditName(exam.name);
    setEditType(exam.type);
    setEditSubjectId(exam.subjectId);
    setEditSubjectName(exam.subject ?? "");
    setEditClassIds(exam.classes.map((c) => c.id));
    setEditDeadlineDate(dl.date);
    setEditDeadlineTime(dl.time);
    setEditTimeLimitMin(exam.timeLimitSec ? String(Math.floor(exam.timeLimitSec / 60)) : "");
    setEditAllowRepeat(exam.allowRepeat);
    setEditRepeatLimit(exam.repeatLimit?.toString() ?? "");
    setEditShuffleQ(exam.shuffleQuestions);
    setEditShuffleO(exam.shuffleOptions);
    setEditOpen(true);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (editClassIds.length === 0) {
      toast.error("至少保留一个参与班级");
      return;
    }
    setBusy(true);
    try {
      const dl = editDeadlineDate ? `${editDeadlineDate}T${editDeadlineTime || "23:59"}` : null;
      const res = await fetch(`/api/exams/${exam.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          type: editType,
          subjectId: editSubjectId,
          subjectName: editSubjectName.trim() || null,
          classIds: editClassIds,
          allowRepeat: editAllowRepeat,
          repeatLimit: editAllowRepeat && editRepeatLimit ? Number(editRepeatLimit) : null,
          deadline: dl ? new Date(dl).toISOString() : null,
          timeLimitSec: editTimeLimitMin ? Number(editTimeLimitMin) * 60 : null,
          shuffleQuestions: editShuffleQ,
          shuffleOptions: editShuffleO,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      toast.success("考试信息、参与班级与科目已保存");
      setEditOpen(false);
      setExam((prev) => ({
        ...prev,
        name: editName.trim(),
        type: editType,
        subjectId: editSubjectId,
        subject: editSubjectName.trim() || null,
        classes: allClasses.filter((c) => editClassIds.includes(c.id)),
        deadline: dl ? new Date(dl).toISOString() : null,
        timeLimitSec: editTimeLimitMin ? Number(editTimeLimitMin) * 60 : null,
        allowRepeat: editAllowRepeat,
        repeatLimit: editAllowRepeat && editRepeatLimit ? Number(editRepeatLimit) : null,
        shuffleQuestions: editShuffleQ,
        shuffleOptions: editShuffleO,
      }));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function restoreExam() {
    setBusy(true);
    try {
      const res = await fetch(`/api/exams/${exam.id}/restore`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "恢复失败");
      toast.success("已恢复上架");
      setExam((prev) => ({ ...prev, deletedAt: null }));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    } finally {
      setBusy(false);
    }
  }

  async function submitCopy(e: React.FormEvent) {
    e.preventDefault();
    if (copyClassIds.length === 0) {
      toast.error("请至少选择一个参与班级");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/exams/${exam.id}/copy`, {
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
      toast.success("已复制考试，正前往新考试详情…");
      setCopyOpen(false);
      router.push(`/teacher/exams/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "复制失败");
    } finally {
      setBusy(false);
    }
  }

  async function deleteExam() {
    setBusy(true);
    try {
      const res = await fetch(`/api/exams/${exam.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "操作失败");
      toast.success(json.data.softDeleted ? "已下架（保留历史作答记录）" : "已删除");
      router.push("/teacher/exams");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
      setBusy(false);
    }
  }

  async function deleteQuestion(q: Question) {
    setBusy(true);
    try {
      const res = await fetch(`/api/exams/${exam.id}/questions/${q.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已从试卷快照移除第 ${q.order} 题`);
      setDeleteQTarget(null);
      setQuestions((prev) => prev.filter((x) => x.id !== q.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  const totalScore = Math.round(questions.reduce((s, q) => s + q.score, 0) * 100) / 100;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => router.push("/teacher/exams")}>
          <ArrowLeft className="size-4" />
          返回考试列表
        </Button>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`/teacher/exams/${exam.id}/stats`)}
          >
            <BarChart3 className="size-4" />
            成绩统计
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setCopyName(`${exam.name}（副本）`);
              setCopyClassIds(exam.classes.map((c) => c.id));
              setCopyDeadline("");
              setCopyOpen(true);
            }}
          >
            <Copy className="size-4" />
            复制考试
          </Button>
          {!isArchived ? (
            <>
              <Button variant="outline" size="sm" onClick={openEdit}>
                <Pencil className="size-4" />
                编辑信息与班级
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setDeleteExamOpen(true)}>
                <Trash2 className="size-4" />
                {hasAttempts ? "下架" : "删除"}
              </Button>
            </>
          ) : (
            <Button size="sm" disabled={busy} onClick={restoreExam}>
              <RotateCcw className="size-4" />
              恢复上架
            </Button>
          )}
        </div>
      </div>

      {isArchived && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container px-5 py-3.5 text-sm text-on-surface-variant">
          <div className="flex items-center gap-2.5">
            <Archive className="size-4 shrink-0" />
            <span>
              该考试已下架归档，学生端不可访问，历史作答数据完整保留，可随时恢复上架。
            </span>
          </div>
          <Button size="sm" disabled={busy} onClick={restoreExam}>
            恢复上架
          </Button>
        </div>
      )}

      <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold text-on-surface">{exam.name}</h1>
          <Badge variant={exam.type === "EXAM" ? "danger" : "primary"}>
            {exam.type === "EXAM" ? "考试" : "练习"}
          </Badge>
          {exam.subject && <Badge variant="neutral">{exam.subject}</Badge>}
          {exam.paperId && exam.paperName && (
            <Link href={`/teacher/papers/${exam.paperId}`}>
              <Badge variant="primary">标准试卷：{exam.paperName}</Badge>
            </Link>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-on-surface-variant">
          <span>
            {questions.length} 道快照题 · 共 {totalScore} 分
          </span>
          <span>{exam.attemptCount} 次作答</span>
          {exam.timeLimitSec && (
            <span className="flex items-center gap-1">
              <Clock className="size-3.5" />
              {Math.floor(exam.timeLimitSec / 60)} 分钟
            </span>
          )}
          <span>
            截止：{exam.deadline ? new Date(exam.deadline).toLocaleString("zh-CN") : "不限"}
          </span>
          {exam.allowRepeat && (
            <span className="flex items-center gap-1">
              <RotateCcw className="size-3.5" />
              可重做{exam.repeatLimit ? `（最多 ${exam.repeatLimit} 次）` : "（不限次数）"}
            </span>
          )}
          {(exam.shuffleQuestions || exam.shuffleOptions) && (
            <span className="flex items-center gap-1">
              <Shuffle className="size-3.5" />
              {[exam.shuffleQuestions && "随机题序", exam.shuffleOptions && "随机选项"]
                .filter(Boolean)
                .join("、")}
            </span>
          )}
          {exam.classes.length > 0 && (
            <span className="flex items-center gap-1">
              <Users className="size-3.5" />
              {exam.classes.map((c) => c.name).join("、")}
            </span>
          )}
        </div>
      </div>

      {/* 试卷题目快照 */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-outline-variant">
        <button
          type="button"
          onClick={() => setQuestionsOpen((o) => !o)}
          className={cn(
            "flex w-full items-center gap-3 bg-surface-container-lowest px-5 py-4 text-left transition-colors hover:bg-surface-container-low",
            questionsOpen && "border-b border-outline-variant",
          )}
        >
          <ListOrdered className="size-4 shrink-0 text-on-surface-variant" />
          <span className="flex-1 text-sm font-medium text-on-surface">试卷题目快照</span>
          <span className="text-xs text-on-surface-variant">
            {hasAttempts
              ? `已有 ${exam.attemptCount} 次作答 · 快照已锁定不可删改`
              : `${questions.length} 题 · 未作答前可移除`}
          </span>
          <ChevronDown
            className={cn(
              "size-4 shrink-0 text-on-surface-variant transition-transform duration-200",
              questionsOpen && "rotate-180",
            )}
          />
        </button>

        {questionsOpen && (
          <div className="bg-surface-container-lowest divide-y divide-outline-variant/50">
            {questions.map((q) => (
              <div key={q.id} className="flex items-start gap-4 px-5 py-4">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-container text-xs font-semibold text-on-surface-variant">
                  {q.order}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="primary">{TYPE_LABEL[q.type] ?? q.type}</Badge>
                    <Badge variant="neutral">{q.score} 分</Badge>
                    {q.sourceBankName && (
                      <Badge variant="neutral">来源：{q.sourceBankName}</Badge>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm text-on-surface">{q.stem}</p>
                </div>
                {!isArchived && !hasAttempts && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteQTarget(q)}
                    className="text-danger"
                  >
                    移除
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 编辑考试信息（含科目与保护性参与班级） */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <form onSubmit={saveEdit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>编辑考试信息与参与班级</DialogTitle>
              <DialogDescription>
                可随时追加新班级；已有学生作答的班级自动锁定不可移除。
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <Label>名称</Label>
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} required />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label>类型</Label>
                  <Select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as "EXAM" | "PRACTICE")}
                  >
                    <option value="PRACTICE">练习</option>
                    <option value="EXAM">考试</option>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>所属科目</Label>
                  <SubjectCombobox
                    subjects={subjects}
                    valueName={editSubjectName}
                    selectedId={editSubjectId}
                    onChange={(next) => {
                      setEditSubjectId(next.subjectId);
                      setEditSubjectName(next.subjectName);
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>参与班级</Label>
                <div className="flex flex-wrap gap-2">
                  {allClasses.map((c) => {
                    const checked = editClassIds.includes(c.id);
                    const locked = checked && exam.lockedClassIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        title={locked ? "该班级已有学生作答记录，禁止移除" : undefined}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs",
                          locked
                            ? "cursor-not-allowed border-outline-variant/60 bg-surface-container text-on-surface-variant"
                            : "cursor-pointer border-outline-variant",
                        )}
                      >
                        <Checkbox
                          checked={checked}
                          disabled={locked}
                          onChange={(e) => {
                            if (e.target.checked) setEditClassIds((prev) => [...prev, c.id]);
                            else setEditClassIds((prev) => prev.filter((id) => id !== c.id));
                          }}
                        />
                        <span>{c.name}</span>
                        {locked && (
                          <span className="inline-flex items-center gap-0.5 text-[11px]">
                            <Lock className="size-3" />
                            已有作答锁定
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label>截止日期（可选）</Label>
                  <div className="flex gap-1.5">
                    <Input
                      type="date"
                      value={editDeadlineDate}
                      onChange={(e) => setEditDeadlineDate(e.target.value)}
                    />
                    {editDeadlineDate && (
                      <Input
                        type="time"
                        value={editDeadlineTime}
                        onChange={(e) => setEditDeadlineTime(e.target.value)}
                        className="w-28"
                      />
                    )}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>答题时长（分钟，留空=不限）</Label>
                  <Input
                    type="number"
                    min={1}
                    value={editTimeLimitMin}
                    onChange={(e) => setEditTimeLimitMin(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={editAllowRepeat}
                    onChange={(e) => setEditAllowRepeat(e.target.checked)}
                  />
                  允许重复作答
                </label>
                {editAllowRepeat && (
                  <Input
                    type="number"
                    min={1}
                    value={editRepeatLimit}
                    onChange={(e) => setEditRepeatLimit(e.target.value)}
                    placeholder="次数上限（空=不限）"
                    className="h-8 w-36 text-xs"
                  />
                )}
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={editShuffleQ}
                    onChange={(e) => setEditShuffleQ(e.target.checked)}
                  />
                  随机题序
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox
                    checked={editShuffleO}
                    onChange={(e) => setEditShuffleO(e.target.checked)}
                  />
                  随机选项
                </label>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "保存中…" : "保存修改"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 复制考试弹窗 */}
      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent>
          <form onSubmit={submitCopy} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>复制发布新考试</DialogTitle>
              <DialogDescription>克隆当前题目快照生成独立考试。</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>新考试名称</Label>
                <Input value={copyName} onChange={(e) => setCopyName(e.target.value)} required />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>参与班级</Label>
                <div className="flex flex-wrap gap-2">
                  {allClasses.map((c) => (
                    <label
                      key={c.id}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant px-3 py-1.5 text-xs"
                    >
                      <Checkbox
                        checked={copyClassIds.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) setCopyClassIds((prev) => [...prev, c.id]);
                          else setCopyClassIds((prev) => prev.filter((id) => id !== c.id));
                        }}
                      />
                      {c.name}
                    </label>
                  ))}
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
              <Button type="button" variant="outline" onClick={() => setCopyOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "创建中…" : "确认复制"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteExamOpen} onOpenChange={setDeleteExamOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              确认{hasAttempts ? "下架" : "删除"}「{exam.name}」？
            </AlertDialogTitle>
            <AlertDialogDescription>
              {hasAttempts
                ? "已有作答记录，下架后学生无法访问，历史成绩保留，可随时恢复上架。"
                : "尚无作答记录，将彻底删除该考试。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                deleteExam();
              }}
            >
              {busy ? "处理中…" : "确认"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteQTarget} onOpenChange={(o) => !o && setDeleteQTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认从本试卷快照移除第 {deleteQTarget?.order} 题？</AlertDialogTitle>
            <AlertDialogDescription>仅影响当前未开考的试卷快照，不影响原题库。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                if (deleteQTarget) deleteQuestion(deleteQTarget);
              }}
            >
              {busy ? "移除中…" : "确认移除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
