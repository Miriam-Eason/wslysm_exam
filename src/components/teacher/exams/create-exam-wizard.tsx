"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Info,
  Search,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SubjectCombobox, type SubjectOption } from "@/components/teacher/subject-combobox";
import {
  CrossBankComposer,
  type ComposerBankOption,
  type ComposedOutput,
} from "@/components/teacher/papers/cross-bank-composer";
import { cn } from "@/lib/utils";

export type WizardPaperOption = {
  id: number;
  name: string;
  subjectId: number | null;
  subject: string | null;
  ownerName: string;
  origin: "own" | "saved" | "shared";
  questionCount: number;
  totalScore: number;
};

type ClassItem = { id: number; name: string; studentCount: number };

const STEPS = [
  { label: "基本信息", icon: Info },
  { label: "试卷来源", icon: BookOpen },
  { label: "参与班级", icon: Users },
  { label: "确认发布", icon: ClipboardList },
];

export function CreateExamWizard({
  banks,
  papers,
  classes,
  subjects,
  initialPaperId,
}: {
  banks: ComposerBankOption[];
  papers: WizardPaperOption[];
  classes: ClassItem[];
  subjects: SubjectOption[];
  initialPaperId?: number | null;
}) {
  const router = useRouter();
  const initialPaper = initialPaperId ? papers.find((p) => p.id === initialPaperId) ?? null : null;

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [name, setName] = useState(initialPaper ? `${initialPaper.name}（测验）` : "");
  const [type, setType] = useState<"EXAM" | "PRACTICE">("PRACTICE");
  const [subjectId, setSubjectId] = useState<number | null>(initialPaper?.subjectId ?? null);
  const [subjectName, setSubjectName] = useState<string>(initialPaper?.subject ?? "");
  const [defaultScore, setDefaultScore] = useState("2");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("23:59");
  const [timeLimitMin, setTimeLimitMin] = useState("45");
  const [allowRepeat, setAllowRepeat] = useState(true);
  const [repeatLimit, setRepeatLimit] = useState("");
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  const [sourceType, setSourceType] = useState<"PAPER" | "BANKS">(
    initialPaper ? "PAPER" : "BANKS",
  );
  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(
    initialPaper?.id ?? null,
  );
  const [paperSearch, setPaperSearch] = useState("");

  const [composed, setComposed] = useState<ComposedOutput>({
    bankIds: [],
    mode: "QUICK",
    blueprint: null,
    items: [],
    totalScore: 0,
  });
  const [saveAsPaper, setSaveAsPaper] = useState(false);
  const [savePaperName, setSavePaperName] = useState("");

  const [classIds, setClassIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  const selectedPaper = papers.find((p) => p.id === selectedPaperId) ?? null;

  const filteredPapers = useMemo(() => {
    const q = paperSearch.trim().toLowerCase();
    if (!q) return papers;
    return papers.filter((p) =>
      `${p.name} ${p.subject ?? ""} ${p.ownerName}`.toLowerCase().includes(q),
    );
  }, [papers, paperSearch]);

  const selectedStudentTotal = classes
    .filter((c) => classIds.includes(c.id))
    .reduce((sum, c) => sum + c.studentCount, 0);

  function canProceed(): boolean {
    if (step === 0) return name.trim().length > 0;
    if (step === 1) {
      if (sourceType === "PAPER") return selectedPaperId !== null;
      return composed.bankIds.length > 0 && composed.items.length > 0;
    }
    if (step === 2) return classIds.length > 0;
    return true;
  }

  async function handleSubmit() {
    if (!canProceed()) return;
    setBusy(true);
    try {
      const deadline = deadlineDate
        ? new Date(`${deadlineDate}T${deadlineTime || "23:59"}`).toISOString()
        : null;

      const payload: Record<string, unknown> = {
        name: name.trim(),
        type,
        sourceType,
        subjectId,
        subjectName: subjectName.trim() || null,
        allowRepeat,
        repeatLimit: allowRepeat && repeatLimit ? Number(repeatLimit) : null,
        deadline,
        timeLimitSec: type === "EXAM" && timeLimitMin ? Number(timeLimitMin) * 60 : null,
        shuffleQuestions,
        shuffleOptions,
        classIds,
        defaultScore: Number(defaultScore) || 2,
      };

      if (sourceType === "PAPER") {
        payload.paperId = selectedPaperId;
      } else {
        payload.bankIds = composed.bankIds;
        payload.selection = composed.items.map((it) => ({
          questionId: it.questionId,
          score: it.score,
        }));
        payload.blueprint = composed.blueprint;
        if (saveAsPaper) {
          payload.saveAsPaper = {
            enabled: true,
            paperName: savePaperName.trim() || `${name.trim()} · 标准试卷`,
            visibility: "DEPARTMENT",
          };
        }
      }

      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "创建失败");
      toast.success("考试已创建并下发至所选班级");
      router.push(`/teacher/exams/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建失败");
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* 步骤指示条 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STEPS.map((s, idx) => {
          const Icon = s.icon;
          const active = step === idx;
          const done = step > idx;
          return (
            <button
              key={s.label}
              type="button"
              disabled={idx > step}
              onClick={() => idx < step && setStep(idx as 0 | 1 | 2 | 3)}
              className={cn(
                "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition",
                active && "border-primary bg-primary-container/50 font-semibold text-primary",
                done && "border-success/30 bg-success-container/30 text-success",
                !active && !done && "border-outline-variant/60 text-on-surface-variant opacity-70",
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-container-lowest text-xs font-bold">
                {done ? <Check className="size-3.5" /> : idx + 1}
              </span>
              <Icon className="size-4 shrink-0" />
              <span className="truncate">{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* Step 0: 基本信息 */}
      {step === 0 && (
        <Card className="p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="examName">考试 / 练习名称</Label>
              <Input
                id="examName"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：第 3 章综合随堂练习 / 期中模拟测试"
                maxLength={100}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>任务类型</Label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["PRACTICE", "日常练习"],
                    ["EXAM", "正式考试"],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      setType(val);
                      if (val === "EXAM") setAllowRepeat(false);
                    }}
                    className={cn(
                      "h-10 rounded-lg border text-sm font-medium transition",
                      type === val
                        ? "border-primary bg-primary-container text-primary"
                        : "border-outline-variant text-on-surface hover:bg-surface-container",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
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
                }}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>每题默认分值</Label>
              <div className="flex items-center gap-2">
                {["1", "2", "5"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setDefaultScore(v)}
                    className={cn(
                      "h-9 rounded-lg border px-3 text-xs font-medium transition",
                      defaultScore === v
                        ? "border-primary bg-primary-container text-primary"
                        : "border-outline-variant text-on-surface",
                    )}
                  >
                    {v} 分
                  </button>
                ))}
                <Input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={defaultScore}
                  onChange={(e) => setDefaultScore(e.target.value)}
                  className="h-9 w-24"
                />
              </div>
            </div>

            {/* 练习与考试均支持可选截止时间 */}
            <div className="flex flex-col gap-1.5">
              <Label>截止时间（可选，留空表示不限截止）</Label>
              <div className="flex gap-2">
                <Input
                  type="date"
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                />
                {deadlineDate && (
                  <Input
                    type="time"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                    className="w-32"
                  />
                )}
              </div>
            </div>

            {type === "EXAM" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="timeLimitMin">单次作答时长（分钟，留空=不限时）</Label>
                <Input
                  id="timeLimitMin"
                  type="number"
                  min={1}
                  value={timeLimitMin}
                  onChange={(e) => setTimeLimitMin(e.target.value)}
                />
              </div>
            )}

            <div className="flex flex-col gap-3 sm:col-span-2">
              <div className="flex flex-wrap gap-6">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={allowRepeat}
                    onChange={(e) => setAllowRepeat(e.target.checked)}
                  />
                  允许学生重复作答
                </label>
                {allowRepeat && (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-on-surface-variant">最多次数：</span>
                    <Input
                      type="number"
                      min={1}
                      value={repeatLimit}
                      onChange={(e) => setRepeatLimit(e.target.value)}
                      placeholder="留空不限"
                      className="h-8 w-28 text-xs"
                    />
                  </div>
                )}
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                  />
                  随机题序
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={shuffleOptions}
                    onChange={(e) => setShuffleOptions(e.target.checked)}
                  />
                  随机选项
                </label>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Step 1: 双轨试卷来源 */}
      {step === 1 && (
        <div className="flex flex-col gap-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setSourceType("PAPER")}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-4 text-left transition",
                sourceType === "PAPER"
                  ? "border-primary bg-primary-container/50 text-primary"
                  : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low",
              )}
            >
              <FileSpreadsheet className="size-5 shrink-0" />
              <div>
                <p className="font-semibold">轨道 A：从已有标准试卷发布</p>
                <p className="text-xs text-on-surface-variant">
                  复用个人或已收藏的系部标准试卷，一键派发新班级
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSourceType("BANKS")}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-4 text-left transition",
                sourceType === "BANKS"
                  ? "border-primary bg-primary-container/50 text-primary"
                  : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low",
              )}
            >
              <BookOpen className="size-5 shrink-0" />
              <div>
                <p className="font-semibold">轨道 B：从题库直接跨库组卷</p>
                <p className="text-xs text-on-surface-variant">
                  多选题库去重抽题并预览换题，默认不污染标准试卷库
                </p>
              </div>
            </button>
          </div>

          {sourceType === "PAPER" ? (
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  选择标准试卷（默认展示自建与已收藏，共 {papers.length} 份）
                </h3>
                <div className="relative w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
                  <Input
                    value={paperSearch}
                    onChange={(e) => setPaperSearch(e.target.value)}
                    placeholder="搜索试卷名称 / 科目"
                    className="h-9 pl-9 text-xs"
                  />
                </div>
              </div>

              {filteredPapers.length === 0 ? (
                <p className="py-10 text-center text-sm text-on-surface-variant">
                  暂无可选标准试卷，请切换「轨道 B：从题库直接组卷」或先去新建试卷。
                </p>
              ) : (
                <div className="grid max-h-96 gap-2.5 overflow-y-auto sm:grid-cols-2">
                  {filteredPapers.map((p) => {
                    const selected = selectedPaperId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPaperId(p.id);
                          if (!subjectId && p.subjectId) {
                            setSubjectId(p.subjectId);
                            setSubjectName(p.subject ?? "");
                          }
                        }}
                        className={cn(
                          "flex flex-col gap-1.5 rounded-xl border p-3.5 text-left transition",
                          selected
                            ? "border-primary bg-primary-container/50"
                            : "border-outline-variant/70 hover:bg-surface-container-low",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-on-surface">{p.name}</span>
                          {p.subject && <Badge variant="neutral">{p.subject}</Badge>}
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          {p.questionCount} 题 · 总分 {p.totalScore} 分 · {p.ownerName}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          ) : (
            <>
              <CrossBankComposer
                banks={banks}
                subjects={subjects}
                defaultScore={Number(defaultScore) || 2}
                onChange={setComposed}
              />

              <Card className="p-4">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-on-surface">
                  <Checkbox
                    checked={saveAsPaper}
                    onChange={(e) => setSaveAsPaper(e.target.checked)}
                  />
                  同时将本次组卷保存为标准试卷（进入试卷库）
                </label>
                {saveAsPaper && (
                  <div className="mt-3 max-w-md">
                    <Input
                      value={savePaperName}
                      onChange={(e) => setSavePaperName(e.target.value)}
                      placeholder={`标准试卷名称（默认：${name.trim() || "本次考试"} · 标准试卷）`}
                    />
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* Step 2: 选择参与班级 */}
      {step === 2 && (
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-on-surface">选择参与班级</h3>
              <p className="text-xs text-on-surface-variant">
                已选 {classIds.length} 个班级 · 共计 {selectedStudentTotal} 名学生
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setClassIds(
                  classIds.length === classes.length ? [] : classes.map((c) => c.id),
                )
              }
            >
              {classIds.length === classes.length ? "取消全选" : "全选授课班级"}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classes.map((c) => {
              const checked = classIds.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={cn(
                    "flex cursor-pointer items-center justify-between rounded-xl border p-4 transition",
                    checked
                      ? "border-primary bg-primary-container/50"
                      : "border-outline-variant/70 hover:bg-surface-container-low",
                  )}
                >
                  <span className="flex items-center gap-2.5 font-medium">
                    <Checkbox
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) setClassIds((prev) => [...prev, c.id]);
                        else setClassIds((prev) => prev.filter((id) => id !== c.id));
                      }}
                    />
                    {c.name}
                  </span>
                  <span className="text-xs text-on-surface-variant">{c.studentCount} 人</span>
                </label>
              );
            })}
          </div>
        </Card>
      )}

      {/* Step 3: 确认发布 */}
      {step === 3 && (
        <Card className="p-6">
          <h3 className="mb-4 text-base font-semibold text-on-surface">确认创建并生成不可变试卷快照</h3>
          <dl className="grid gap-3 rounded-xl bg-surface-container-low p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-on-surface-variant">任务名称</dt>
              <dd className="font-semibold">{name}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">类型 / 科目</dt>
              <dd>
                {type === "EXAM" ? "正式考试" : "日常练习"} · {subjectName || "未归类"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">试卷来源与题量</dt>
              <dd>
                {sourceType === "PAPER"
                  ? `标准试卷「${selectedPaper?.name}」（${selectedPaper?.questionCount} 题 · ${selectedPaper?.totalScore} 分）`
                  : `跨库组卷（${composed.items.length} 题 · ${composed.totalScore} 分）${
                      saveAsPaper ? " · 同步存为标准试卷" : ""
                    }`}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">参与班级</dt>
              <dd>
                {classes
                  .filter((c) => classIds.includes(c.id))
                  .map((c) => c.name)
                  .join("、")}{" "}
                （共 {selectedStudentTotal} 人）
              </dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">截止时间</dt>
              <dd>{deadlineDate ? `${deadlineDate} ${deadlineTime}` : "不限截止"}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">规则</dt>
              <dd>
                {allowRepeat
                  ? `可重做${repeatLimit ? `（上限 ${repeatLimit} 次）` : "（不限次数）"}`
                  : "限作答 1 次"}
                {type === "EXAM" && timeLimitMin ? ` · 限时 ${timeLimitMin} 分钟` : ""}
              </dd>
            </div>
          </dl>
        </Card>
      )}

      {/* 底部向导翻页按钮 */}
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={step === 0 || busy}
          onClick={() => setStep((s) => Math.max(0, s - 1) as 0 | 1 | 2 | 3)}
        >
          <ChevronLeft className="size-4" />
          上一步
        </Button>

        {step < 3 ? (
          <Button
            type="button"
            disabled={!canProceed()}
            onClick={() => setStep((s) => Math.min(3, s + 1) as 0 | 1 | 2 | 3)}
          >
            下一步
            <ChevronRight className="size-4" />
          </Button>
        ) : (
          <Button type="button" disabled={busy} onClick={handleSubmit}>
            {busy ? "创建中…" : "确认创建并发布"}
          </Button>
        )}
      </div>
    </div>
  );
}
