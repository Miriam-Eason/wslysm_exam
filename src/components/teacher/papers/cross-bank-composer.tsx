"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { RefreshCw, Search, Trash2, Plus, Sparkles, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  QUESTION_TYPES,
  DIFFICULTIES,
  QUESTION_TYPE_LABELS,
  DIFFICULTY_LABELS,
  type QType,
  type Diff,
} from "@/lib/question";
import type { ComposeRule } from "@/lib/exam-compose";
import type { SubjectOption } from "@/components/teacher/subject-combobox";

export type ComposerBankOption = {
  id: number;
  name: string;
  subjectId: number | null;
  subject: string | null;
  ownerName: string;
  origin: "own" | "saved" | "shared";
  questionCount: number;
};

export type ComposedPreviewItem = {
  questionId: number;
  bankId: number;
  bankName: string;
  order: number;
  score: number;
  ruleIndex: number;
  type: QType;
  difficulty: Diff;
  unit: string | null;
  knowledgePoint: string | null;
  stem: string;
};

export type ComposeMode = "WHOLE" | "QUICK" | "DETAILED";

export type ComposedOutput = {
  bankIds: number[];
  mode: ComposeMode;
  blueprint: { mode: ComposeMode; bankIds: number[]; rules: ComposeRule[] } | null;
  items: ComposedPreviewItem[];
  totalScore: number;
};

type DimResponse = {
  rawTotal: number;
  total: number;
  duplicateRemoved: number;
  units: { value: string; count: number }[];
  knowledgePoints: { value: string; count: number }[];
  types: { value: QType; count: number }[];
  difficulties: { value: Diff; count: number }[];
};

type RuleDraft = {
  unit: string; // "__ANY__" | "" | value
  knowledgePoint: string; // "__ANY__" | "" | value
  type: "" | QType;
  difficulty: "" | Diff;
  count: string;
  score: string;
};

export function CrossBankComposer({
  banks,
  subjects,
  defaultScore = 2,
  onChange,
}: {
  banks: ComposerBankOption[];
  subjects: SubjectOption[];
  defaultScore?: number;
  onChange: (output: ComposedOutput) => void;
}) {
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankIds, setSelectedBankIds] = useState<number[]>([]);
  const [mode, setMode] = useState<ComposeMode>("QUICK");

  const [dims, setDims] = useState<DimResponse | null>(null);
  const [dimsLoading, setDimsLoading] = useState(false);

  const [quickCounts, setQuickCounts] = useState<Record<QType, { count: string; score: string }>>({
    SINGLE_CHOICE: { count: "5", score: String(defaultScore) },
    MULTIPLE_CHOICE: { count: "3", score: String(defaultScore) },
    TRUE_FALSE: { count: "2", score: String(defaultScore) },
    FILL_BLANK: { count: "0", score: String(defaultScore) },
  });

  const [detailedRules, setDetailedRules] = useState<RuleDraft[]>([
    {
      unit: "__ANY__",
      knowledgePoint: "__ANY__",
      type: "",
      difficulty: "",
      count: "10",
      score: String(defaultScore),
    },
  ]);

  const [lastRules, setLastRules] = useState<ComposeRule[]>([]);
  const [previewItems, setPreviewItems] = useState<ComposedPreviewItem[]>([]);
  const [hasShortfall, setHasShortfall] = useState(false);
  const [duplicateRemoved, setDuplicateRemoved] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return banks.filter((b) => {
      if (subjectFilter === "none" && (b.subjectId !== null || b.subject)) return false;
      if (subjectFilter !== "all" && subjectFilter !== "none") {
        if (String(b.subjectId ?? "") !== subjectFilter) return false;
      }
      if (q) {
        const hay = `${b.name} ${b.subject ?? ""} ${b.ownerName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [banks, subjectFilter, bankSearch]);

  useEffect(() => {
    if (selectedBankIds.length === 0) return;
    let active = true;
    fetch("/api/compose/dimensions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bankIds: selectedBankIds }),
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (active && ok && json.ok) {
          setDims(json.data);
        }
      })
      .finally(() => {
        if (active) setDimsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBankIds]);

  function emitItems(
    nextItems: ComposedPreviewItem[],
    nextMode: ComposeMode = mode,
    rules: ComposeRule[] = lastRules,
  ) {
    const normalized = nextItems.map((it, idx) => ({ ...it, order: idx + 1 }));
    const totalScore = Math.round(normalized.reduce((s, it) => s + it.score, 0) * 100) / 100;
    setPreviewItems(normalized);
    onChange({
      bankIds: selectedBankIds,
      mode: nextMode,
      blueprint: { mode: nextMode, bankIds: selectedBankIds, rules },
      items: normalized,
      totalScore,
    });
  }

  function toggleBank(id: number) {
    const next = selectedBankIds.includes(id)
      ? selectedBankIds.filter((x) => x !== id)
      : [...selectedBankIds, id];
    setSelectedBankIds(next);
    setPreviewItems([]);
    if (next.length === 0) {
      setDims(null);
      setDimsLoading(false);
    } else {
      setDimsLoading(true);
    }
    onChange({
      bankIds: [],
      mode,
      blueprint: null,
      items: [],
      totalScore: 0,
    });
  }

  function buildRules(): ComposeRule[] {
    if (mode === "WHOLE") return [];
    if (mode === "QUICK") {
      const rules: ComposeRule[] = [];
      for (const t of QUESTION_TYPES) {
        const count = Number(quickCounts[t].count);
        const score = Number(quickCounts[t].score) || defaultScore;
        if (count > 0) {
          rules.push({
            unit: null,
            knowledgePoint: null,
            type: t,
            difficulty: null,
            count,
            score,
          });
        }
      }
      return rules;
    }
    return detailedRules
      .filter((r) => Number(r.count) > 0)
      .map((r) => ({
        unit: r.unit === "__ANY__" ? null : r.unit,
        knowledgePoint: r.knowledgePoint === "__ANY__" ? null : r.knowledgePoint,
        type: r.type || null,
        difficulty: r.difficulty || null,
        count: Number(r.count),
        score: Number(r.score) || defaultScore,
      }));
  }

  async function runPreview() {
    if (selectedBankIds.length === 0) {
      toast.error("请先勾选至少一个题库");
      return;
    }
    const rules = buildRules();
    if (mode !== "WHOLE" && rules.length === 0) {
      toast.error("请设置至少一条有效抽题数量");
      return;
    }

    setPreviewBusy(true);
    try {
      const res = await fetch("/api/compose/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankIds: selectedBankIds,
          mode,
          rules,
          defaultScore,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "抽题预览失败");

      setLastRules(rules);
      setHasShortfall(Boolean(json.data.hasShortfall));
      setDuplicateRemoved(Number(json.data.duplicateRemoved ?? 0));
      emitItems(json.data.items, mode, rules);
      if (json.data.items.length === 0) {
        toast.error("当前条件下未能抽出题目，请调整规则");
      } else {
        toast.success(`已抽出 ${json.data.totalCount} 道题（总分 ${json.data.totalScore} 分）`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "抽题预览失败");
    } finally {
      setPreviewBusy(false);
    }
  }

  async function replaceOne(idx: number) {
    const item = previewItems[idx];
    if (!item) return;
    setReplacingIdx(idx);
    try {
      const matchedRule = lastRules[item.ruleIndex];
      const rule = matchedRule
        ? {
            unit: matchedRule.unit,
            knowledgePoint: matchedRule.knowledgePoint,
            type: matchedRule.type,
            difficulty: matchedRule.difficulty,
            count: 1,
            score: item.score,
          }
        : {
            unit: null,
            knowledgePoint: null,
            type: item.type,
            difficulty: null,
            count: 1,
            score: item.score,
          };

      const res = await fetch("/api/compose/replace-one", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankIds: selectedBankIds,
          rule,
          excludeQuestionIds: previewItems.map((p) => p.questionId),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "暂无可替换题目");

      const next = previewItems.slice();
      next[idx] = {
        ...json.data,
        order: item.order,
        score: item.score,
        ruleIndex: item.ruleIndex,
      };
      emitItems(next);
      toast.success(`第 ${idx + 1} 题已替换为新题`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "换题失败");
    } finally {
      setReplacingIdx(null);
    }
  }

  const totalScore =
    Math.round(previewItems.reduce((s, it) => s + it.score, 0) * 100) / 100;

  return (
    <div className="flex flex-col gap-5">
      {/* 第一区：跨科目多选题库 */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-on-surface">
              1. 勾选来源题库（可跨科目多选，默认展示自建与已收藏）
            </h3>
            <p className="text-xs text-on-surface-variant">
              已选 {selectedBankIds.length} 个题库
              {dims && !dimsLoading
                ? ` · 去重后可用 ${dims.total} 题${dims.duplicateRemoved > 0 ? `（已自动去重 ${dims.duplicateRemoved} 题）` : ""}`
                : dimsLoading
                  ? " · 统计库存中…"
                  : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="h-9 w-36 text-xs"
            >
              <option value="all">全部科目</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              <option value="none">未归类</option>
            </Select>
            <div className="relative w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant/60" />
              <Input
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="筛选题库名"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBanks.length === 0 ? (
            <p className="col-span-full py-6 text-center text-xs text-on-surface-variant">
              暂无可用题库（可先在「题库管理」新建或收藏系部共享题库）
            </p>
          ) : (
            filteredBanks.map((b) => {
              const checked = selectedBankIds.includes(b.id);
              return (
                <label
                  key={b.id}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition ${
                    checked
                      ? "border-primary bg-primary-container/45"
                      : "border-outline-variant/70 hover:bg-surface-container-low"
                  }`}
                >
                  <Checkbox
                    checked={checked}
                    onChange={() => toggleBank(b.id)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-on-surface">{b.name}</p>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      {b.subject ?? "未归类"} · {b.questionCount} 题
                      {b.origin === "saved" ? ` · 引用(${b.ownerName})` : ""}
                    </p>
                  </div>
                </label>
              );
            })
          )}
        </div>
      </Card>

      {/* 第二区：抽题模式与规则 */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-on-surface">2. 配置组卷方式并抽题预览</h3>
          <div className="flex items-center gap-1 rounded-xl bg-surface-container p-1 text-xs">
            {(
              [
                ["WHOLE", "整库全选"],
                ["QUICK", "按题型快捷抽题"],
                ["DETAILED", "按单元/知识点明细抽题"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={`rounded-lg px-3 py-1.5 font-medium transition ${
                  mode === k
                    ? "bg-surface-container-lowest text-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {mode === "WHOLE" && (
          <p className="mb-3 text-xs text-on-surface-variant">
            将纳入所选题库去重后的全部题目（默认每题 {defaultScore} 分，预览后仍可单题调整或移除）。
          </p>
        )}

        {mode === "QUICK" && (
          <div className="mb-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {QUESTION_TYPES.map((t) => {
              const avail = dims?.types.find((x) => x.value === t)?.count ?? null;
              return (
                <div
                  key={t}
                  className="flex flex-col gap-2 rounded-xl border border-outline-variant/60 p-3"
                >
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{QUESTION_TYPE_LABELS[t]}</span>
                    {avail !== null && (
                      <span className="text-on-surface-variant">可用 {avail}</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[11px] text-on-surface-variant">题数</span>
                      <Input
                        type="number"
                        min={0}
                        max={500}
                        value={quickCounts[t].count}
                        onChange={(e) =>
                          setQuickCounts((prev) => ({
                            ...prev,
                            [t]: { ...prev[t], count: e.target.value },
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-on-surface-variant">每题分值</span>
                      <Input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={quickCounts[t].score}
                        onChange={(e) =>
                          setQuickCounts((prev) => ({
                            ...prev,
                            [t]: { ...prev[t], score: e.target.value },
                          }))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {mode === "DETAILED" && (
          <div className="mb-3 flex flex-col gap-2.5">
            {detailedRules.map((rule, idx) => (
              <div
                key={idx}
                className="grid items-end gap-2 rounded-xl border border-outline-variant/60 p-3 sm:grid-cols-6"
              >
                <div>
                  <span className="mb-1 block text-[11px] text-on-surface-variant">单元</span>
                  <Select
                    value={rule.unit}
                    onChange={(e) => {
                      const next = detailedRules.slice();
                      next[idx] = { ...rule, unit: e.target.value };
                      setDetailedRules(next);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="__ANY__">不限单元</option>
                    {(dims?.units ?? []).map((u) => (
                      <option key={u.value || "__EMPTY__"} value={u.value}>
                        {u.value || "未标注"} ({u.count})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] text-on-surface-variant">知识点</span>
                  <Select
                    value={rule.knowledgePoint}
                    onChange={(e) => {
                      const next = detailedRules.slice();
                      next[idx] = { ...rule, knowledgePoint: e.target.value };
                      setDetailedRules(next);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="__ANY__">不限知识点</option>
                    {(dims?.knowledgePoints ?? []).map((kp) => (
                      <option key={kp.value || "__EMPTY__"} value={kp.value}>
                        {kp.value || "未标注"} ({kp.count})
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] text-on-surface-variant">题型</span>
                  <Select
                    value={rule.type}
                    onChange={(e) => {
                      const next = detailedRules.slice();
                      next[idx] = { ...rule, type: e.target.value as "" | QType };
                      setDetailedRules(next);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="">不限题型</option>
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {QUESTION_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] text-on-surface-variant">难度</span>
                  <Select
                    value={rule.difficulty}
                    onChange={(e) => {
                      const next = detailedRules.slice();
                      next[idx] = { ...rule, difficulty: e.target.value as "" | Diff };
                      setDetailedRules(next);
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="">不限难度</option>
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {DIFFICULTY_LABELS[d]}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <span className="mb-1 block text-[11px] text-on-surface-variant">题数</span>
                    <Input
                      type="number"
                      min={1}
                      value={rule.count}
                      onChange={(e) => {
                        const next = detailedRules.slice();
                        next[idx] = { ...rule, count: e.target.value };
                        setDetailedRules(next);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div>
                    <span className="mb-1 block text-[11px] text-on-surface-variant">分值</span>
                    <Input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={rule.score}
                      onChange={(e) => {
                        const next = detailedRules.slice();
                        next[idx] = { ...rule, score: e.target.value };
                        setDetailedRules(next);
                      }}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={detailedRules.length <= 1}
                    onClick={() =>
                      setDetailedRules((prev) => prev.filter((_, i) => i !== idx))
                    }
                  >
                    <Trash2 className="size-4 text-danger" />
                  </Button>
                </div>
              </div>
            ))}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setDetailedRules((prev) => [
                    ...prev,
                    {
                      unit: "__ANY__",
                      knowledgePoint: "__ANY__",
                      type: "",
                      difficulty: "",
                      count: "5",
                      score: String(defaultScore),
                    },
                  ])
                }
              >
                <Plus className="size-4" />
                添加一条规则
              </Button>
            </div>
          </div>
        )}

        <Button
          type="button"
          disabled={previewBusy || selectedBankIds.length === 0}
          onClick={runPreview}
        >
          <Sparkles className="size-4" />
          {previewBusy ? "抽题中…" : previewItems.length > 0 ? "重新预览抽题" : "生成预览抽题"}
        </Button>
      </Card>

      {/* 第三区：抽题预览与单题换一换 / 移除 */}
      {previewItems.length > 0 && (
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-on-surface">
                3. 选题预览（共 {previewItems.length} 题 · 总分 {totalScore} 分）
              </h3>
              {duplicateRemoved > 0 && (
                <Badge variant="primary">跨库已去重 {duplicateRemoved} 题</Badge>
              )}
              {hasShortfall && (
                <Badge variant="warning">
                  <AlertTriangle className="mr-1 size-3" />
                  部分规则题库库存不足，已按最大可用抽取
                </Badge>
              )}
            </div>
          </div>

          <div className="flex max-h-96 flex-col gap-2 overflow-y-auto pr-1">
            {previewItems.map((it, idx) => (
              <div
                key={`${it.questionId}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/60 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-primary">#{idx + 1}</span>
                    <Badge variant="primary">{QUESTION_TYPE_LABELS[it.type]}</Badge>
                    <Badge variant="neutral">来源：{it.bankName}</Badge>
                    {it.unit && <span className="text-on-surface-variant">{it.unit}</span>}
                  </div>
                  <p className="mt-1 truncate text-on-surface">{it.stem}</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xs">
                    <Input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={it.score}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (val >= 0.5) {
                          const next = previewItems.slice();
                          next[idx] = { ...it, score: val };
                          emitItems(next);
                        }
                      }}
                      className="h-8 w-16 text-xs tabular-nums"
                    />
                    <span className="text-on-surface-variant">分</span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={replacingIdx === idx}
                    onClick={() => replaceOne(idx)}
                  >
                    <RefreshCw className={`size-3.5 ${replacingIdx === idx ? "animate-spin" : ""}`} />
                    换一题
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => emitItems(previewItems.filter((_, i) => i !== idx))}
                    aria-label="移除该题"
                  >
                    <Trash2 className="size-3.5 text-danger" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
