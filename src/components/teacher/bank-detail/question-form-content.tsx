"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Textarea } from "@/components/arc/textarea/textarea";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  letterForIndex,
  type Diff,
  type QType,
} from "@/lib/question";
import type { BankDetailQuestion } from "./types";
import styles from "./question-form-content.module.css";

function initialFormState(question: BankDetailQuestion | null) {
  const type: QType = question?.type ?? "SINGLE_CHOICE";
  const isChoice =
    question &&
    (question.type === "SINGLE_CHOICE" || question.type === "MULTIPLE_CHOICE");
  const options = isChoice
    ? (question.options ?? []).map((option) => option.text)
    : ["", ""];
  const answer = isChoice ? ((question.answer as string[]) ?? []) : [];
  const correctIdx = new Set(
    isChoice
      ? (question.options ?? [])
          .map((option, index) => (answer.includes(option.key) ? index : -1))
          .filter((index) => index >= 0)
      : [],
  );

  return {
    type,
    stem: question?.stem ?? "",
    difficulty: (question?.difficulty ?? "MEDIUM") as Diff,
    unit: question?.unit ?? "",
    knowledgePoint: question?.knowledgePoint ?? "",
    analysis: question?.analysis ?? "",
    options,
    correctIdx,
    tfAnswer:
      question?.type === "TRUE_FALSE"
        ? (((question.answer as string[])?.[0] as "T" | "F") ?? "T")
        : ("T" as const),
    blanks:
      question?.type === "FILL_BLANK"
        ? ((question.answer as string[][]) ?? [[""]]).map((blank) => blank.join("/"))
        : [""],
  };
}

export type QuestionFormContentProps = {
  bankId: number;
  question: BankDetailQuestion | null;
  courseChapters: { id: number; name: string }[];
  onCancel: () => void;
  onSaved: (message: string) => Promise<void> | void;
};

export function QuestionFormContent({
  bankId,
  question,
  courseChapters,
  onCancel,
  onSaved,
}: QuestionFormContentProps) {
  const initial = initialFormState(question);
  const [type, setType] = useState<QType>(initial.type);
  const [stem, setStem] = useState(initial.stem);
  const [difficulty, setDifficulty] = useState<Diff>(initial.difficulty);
  const [unit, setUnit] = useState(initial.unit);
  const [knowledgePoint, setKnowledgePoint] = useState(initial.knowledgePoint);
  const [analysis, setAnalysis] = useState(initial.analysis);
  const [options, setOptions] = useState<string[]>(initial.options);
  const [correctIdx, setCorrectIdx] = useState<Set<number>>(initial.correctIdx);
  const [tfAnswer, setTfAnswer] = useState<"T" | "F">(initial.tfAnswer);
  const [blanks, setBlanks] = useState<string[]>(initial.blanks);
  const [chapterMenuOpen, setChapterMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chapterWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (chapterWrapRef.current && !chapterWrapRef.current.contains(e.target as Node)) {
        setChapterMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const isChoice = type === "SINGLE_CHOICE" || type === "MULTIPLE_CHOICE";

  function switchType(next: QType) {
    setType(next);
    setOptions(["", ""]);
    setCorrectIdx(new Set());
    setTfAnswer("T");
    setBlanks([""]);
    setError(null);
  }

  function toggleCorrect(i: number) {
    setCorrectIdx((prev) => {
      if (type === "SINGLE_CHOICE") return new Set([i]);
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function removeOption(i: number) {
    setOptions((opts) => opts.filter((_, idx) => idx !== i));
    setCorrectIdx((prev) => {
      const next = new Set<number>();
      [...prev].forEach((c) => {
        if (c < i) next.add(c);
        else if (c > i) next.add(c - 1);
      });
      return next;
    });
  }

  function buildPayload() {
    const baseFields = {
      stem: stem.trim(),
      difficulty,
      unit: unit.trim() || null,
      knowledgePoint: knowledgePoint.trim() || null,
      analysis: analysis.trim() || null,
    };
    if (isChoice) {
      return {
        ...baseFields,
        type,
        options: options.map((t, i) => ({ key: letterForIndex(i), text: t.trim() })),
        answer: [...correctIdx].sort((a, b) => a - b).map((i) => letterForIndex(i)),
      };
    }
    if (type === "TRUE_FALSE") {
      return { ...baseFields, type, answer: [tfAnswer] };
    }
    return {
      ...baseFields,
      type,
      answer: blanks.map((b) =>
        b
          .split("/")
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    };
  }

  function validate(): string | null {
    if (!stem.trim()) return "请填写题干内容";
    if (isChoice) {
      if (options.length < 2) return "选择题至少需要 2 个选项";
      if (options.some((o) => !o.trim())) return "选项内容不能为空";
      if (correctIdx.size === 0) return "请标记正确答案";
      if (type === "SINGLE_CHOICE" && correctIdx.size !== 1) return "单选题只能有 1 个正确答案";
    }
    if (type === "FILL_BLANK") {
      if (blanks.length === 0) return "至少保留 1 个填空";
      if (
        blanks.some(
          (b) =>
            b
              .split("/")
              .map((s) => s.trim())
              .filter(Boolean).length === 0,
        )
      ) {
        return "每个空至少填写 1 个可接受答案";
      }
    }
    return null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const url = question ? `/api/questions/${question.id}` : `/api/banks/${bankId}/questions`;
      const res = await fetch(url, {
        method: question ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload()),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "保存失败，请检查内容后重试");
      }
      await onSaved(question ? "题目已更新" : "题目已添加");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请稍后重试");
    } finally {
      setBusy(false);
    }
  }

  const chapterQuery = unit.trim().toLowerCase();
  const matchedChapters = courseChapters.filter((ch) =>
    !chapterQuery ? true : ch.name.toLowerCase().includes(chapterQuery),
  );

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && (
        <Alert tone="danger" title="无法保存题目" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <div className={`${styles.fieldBlock} ${styles.segmentedWrap}`}>
        <span className={styles.fieldLabel}>题型</span>
        <SegmentedControl
          label="题型"
          fullWidth
          value={type}
          onValueChange={(next) => switchType(next as QType)}
          options={QUESTION_TYPES.map((t) => ({
            value: t,
            label: QUESTION_TYPE_LABELS[t],
          }))}
        />
      </div>

      <Textarea
        label={type === "FILL_BLANK" ? "题干（用 ____ 表示填空位置）" : "题干"}
        value={stem}
        onChange={(e) => setStem(e.target.value)}
        placeholder={type === "FILL_BLANK" ? "例：中国的首都是____。" : "请输入题目题干"}
        rows={3}
        required
        disabled={busy}
      />

      {isChoice && (
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>
            选项与答案
            <span className={styles.fieldHint}>
              （{type === "SINGLE_CHOICE" ? "点击字母标记 1 个正确项" : "点击字母勾选多个正确项"}）
            </span>
          </span>

          <div className={styles.listStack}>
            {options.map((opt, i) => {
              const correct = correctIdx.has(i);
              const letter = letterForIndex(i);
              return (
                <div key={i} className={styles.optionRow}>
                  <button
                    type="button"
                    className={styles.keyButton}
                    data-correct={correct ? "true" : undefined}
                    aria-pressed={correct}
                    aria-label={
                      correct ? `取消选项 ${letter} 为正确答案` : `标记选项 ${letter} 为正确答案`
                    }
                    onClick={() => toggleCorrect(i)}
                    disabled={busy}
                  >
                    {correct ? <Check size={16} strokeWidth={1.75} aria-hidden={true} /> : letter}
                  </button>

                  <div className={`${styles.optionInputWrap} arcSrLabelField`}>
                    <Input
                      label={`选项 ${letter}`}
                      value={opt}
                      onChange={(e) =>
                        setOptions((prev) => prev.map((x, idx) => (idx === i ? e.target.value : x)))
                      }
                      placeholder={`选项 ${letter}`}
                      disabled={busy}
                    />
                  </div>

                  <button
                    type="button"
                    className={styles.removeIconBtn}
                    onClick={() => removeOption(i)}
                    disabled={busy || options.length <= 2}
                    aria-label={`删除选项 ${letter}`}
                  >
                    <X size={16} strokeWidth={1.75} aria-hidden={true} />
                  </button>
                </div>
              );
            })}
          </div>

          {options.length < 8 && (
            <div className={styles.inlineAddRow}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => setOptions((prev) => [...prev, ""])}
              >
                <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
                <span>添加选项</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {type === "TRUE_FALSE" && (
        <div className={`${styles.fieldBlock} ${styles.segmentedWrap}`}>
          <span className={styles.fieldLabel}>正确答案</span>
          <SegmentedControl
            label="正确答案"
            fullWidth
            value={tfAnswer}
            onValueChange={(v) => setTfAnswer(v as "T" | "F")}
            options={[
              { value: "T", label: "正确" },
              { value: "F", label: "错误" },
            ]}
          />
        </div>
      )}

      {type === "FILL_BLANK" && (
        <div className={styles.fieldBlock}>
          <span className={styles.fieldLabel}>
            各空可接受答案
            <span className={styles.fieldHint}>（同空多个答案用 / 分隔，命中任一即判对）</span>
          </span>

          <div className={styles.listStack}>
            {blanks.map((b, i) => (
              <div key={i} className={styles.optionRow}>
                <span className={styles.blankBadge}>空 {i + 1}</span>
                <div className={`${styles.optionInputWrap} arcSrLabelField`}>
                  <Input
                    label={`第 ${i + 1} 空答案`}
                    value={b}
                    onChange={(e) =>
                      setBlanks((prev) =>
                        prev.map((x, idx) => (idx === i ? e.target.value : x)),
                      )
                    }
                    placeholder="如：北京/京城"
                    disabled={busy}
                  />
                </div>
                <button
                  type="button"
                  className={styles.removeIconBtn}
                  onClick={() => setBlanks((prev) => prev.filter((_, idx) => idx !== i))}
                  disabled={busy || blanks.length <= 1}
                  aria-label={`删除第 ${i + 1} 空`}
                >
                  <X size={16} strokeWidth={1.75} aria-hidden={true} />
                </button>
              </div>
            ))}
          </div>

          <div className={styles.inlineAddRow}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => setBlanks((prev) => [...prev, ""])}
            >
              <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
              <span>添加填空</span>
            </Button>
          </div>
        </div>
      )}

      <div className={styles.twoCol}>
        <div className={styles.chapterField} ref={chapterWrapRef}>
          <Input
            label="所属章节（可选）"
            value={unit}
            onFocus={() => {
              if (courseChapters.length > 0) setChapterMenuOpen(true);
            }}
            onChange={(e) => {
              setUnit(e.target.value);
              if (courseChapters.length > 0) setChapterMenuOpen(true);
            }}
            placeholder="选择或输入章节名称"
            maxLength={100}
            disabled={busy}
          />
          {chapterMenuOpen && matchedChapters.length > 0 && (
            <div className={styles.chapterMenu} role="listbox" aria-label="课程大纲章节">
              {matchedChapters.map((ch) => {
                const selected = ch.name === unit.trim();
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-selected={selected ? "true" : undefined}
                    className={styles.chapterOption}
                    onClick={() => {
                      setUnit(ch.name);
                      setChapterMenuOpen(false);
                    }}
                  >
                    <span>{ch.name}</span>
                    {selected && <Check size={14} strokeWidth={1.75} aria-hidden={true} />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <Input
          label="知识点（可选）"
          value={knowledgePoint}
          onChange={(e) => setKnowledgePoint(e.target.value)}
          placeholder="如：热菜烹调技法"
          maxLength={100}
          disabled={busy}
        />
      </div>

      <div className={`${styles.fieldBlock} ${styles.segmentedWrap}`}>
        <span className={styles.fieldLabel}>题目难度</span>
        <SegmentedControl
          label="题目难度"
          fullWidth
          value={difficulty}
          onValueChange={(v) => setDifficulty(v as Diff)}
          options={DIFFICULTIES.map((d) => ({
            value: d,
            label: DIFFICULTY_LABELS[d],
          }))}
        />
      </div>

      <Textarea
        label="答案解析（可选）"
        value={analysis}
        onChange={(e) => setAnalysis(e.target.value)}
        placeholder="填写解题思路或易错点提示"
        rows={2}
        disabled={busy}
      />

      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          取消
        </Button>
        <Button type="submit" variant="primary" loading={busy} disabled={busy}>
          {question ? "保存修改" : "添加题目"}
        </Button>
      </div>
    </form>
  );
}
