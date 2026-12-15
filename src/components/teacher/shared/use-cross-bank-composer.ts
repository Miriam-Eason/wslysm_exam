"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import type { ComposeRule, ResolvedRule } from "@/lib/exam-compose";
import { QUESTION_TYPES, type QType } from "@/lib/question";
import type {
  ComposeMode,
  ComposedPreviewItem,
  ComposerBankOption,
  DimResponse,
  RuleDraft,
} from "./types";

export type RunPreviewCallbacks = {
  onNoBanks?: () => void;
  onNoRules?: () => void;
  onSuccess?: (summary: { totalCount: number; totalScore: number }) => void;
  onEmpty?: () => void;
  onError?: (message: string) => void;
};

export function useCrossBankComposer({
  banks,
  initialMode = "QUICK",
  initialWholeScore = 2,
}: {
  banks: ComposerBankOption[];
  initialMode?: ComposeMode;
  initialWholeScore?: number;
}) {
  const { toast } = useToastStack();

  const [bankSubjectFilter, setBankSubjectFilter] = useState("__ALL__");
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankIds, setSelectedBankIds] = useState<number[]>([]);
  const [dims, setDims] = useState<DimResponse | null>(null);
  const [dimsLoading, setDimsLoading] = useState(false);

  const [mode, setMode] = useState<ComposeMode>(initialMode);
  const [wholeScore, setWholeScore] = useState(initialWholeScore);
  const [quickCounts, setQuickCounts] = useState<Record<QType, { count: number; score: number }>>({
    SINGLE_CHOICE: { count: 5, score: 2 },
    MULTIPLE_CHOICE: { count: 3, score: 2 },
    TRUE_FALSE: { count: 2, score: 2 },
    FILL_BLANK: { count: 0, score: 2 },
  });

  const ruleSeqRef = useRef(2);
  const [detailedRules, setDetailedRules] = useState<RuleDraft[]>([
    {
      id: "rule-1",
      unit: "__ANY__",
      knowledgePoint: "__ANY__",
      type: "__ANY__",
      difficulty: "__ANY__",
      count: 10,
      score: 2,
    },
  ]);

  const [lastRules, setLastRules] = useState<ComposeRule[]>([]);
  const [ruleResults, setRuleResults] = useState<ResolvedRule[]>([]);
  const [activeRuleIds, setActiveRuleIds] = useState<string[]>([]);
  const [previewItems, setPreviewItems] = useState<ComposedPreviewItem[]>([]);
  const [hasShortfall, setHasShortfall] = useState(false);
  const [duplicateRemoved, setDuplicateRemoved] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);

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

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return banks.filter((b) => {
      if (bankSubjectFilter === "__NONE__" && (b.subjectId !== null || b.subject)) return false;
      if (bankSubjectFilter !== "__ALL__" && bankSubjectFilter !== "__NONE__") {
        if (String(b.subjectId ?? "") !== bankSubjectFilter) return false;
      }
      if (q) {
        const hay = `${b.name} ${b.subject ?? ""} ${b.ownerName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [banks, bankSubjectFilter, bankSearch]);

  const selectedBanksList = useMemo(
    () =>
      selectedBankIds
        .map((id) => banks.find((b) => b.id === id))
        .filter((b): b is ComposerBankOption => Boolean(b)),
    [selectedBankIds, banks],
  );

  const toggleBank = useCallback(
    (id: number) => {
      setSelectedBankIds((prev) => {
        const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
        if (next.length === 0) {
          setDims(null);
          setDimsLoading(false);
        } else {
          setDimsLoading(true);
        }
        return next;
      });
      setPreviewItems([]);
      setRuleResults([]);
      setHasShortfall(false);
      setDuplicateRemoved(0);
    },
    [],
  );

  const buildRulesWithIds = useCallback((): { rules: ComposeRule[]; ruleIds: string[] } => {
    if (mode === "WHOLE") return { rules: [], ruleIds: [] };
    if (mode === "QUICK") {
      const rules: ComposeRule[] = [];
      const ruleIds: string[] = [];
      for (const t of QUESTION_TYPES) {
        const entry = quickCounts[t];
        if (entry.count > 0) {
          rules.push({
            unit: null,
            knowledgePoint: null,
            type: t,
            difficulty: null,
            count: entry.count,
            score: entry.score || 2,
          });
          ruleIds.push(t);
        }
      }
      return { rules, ruleIds };
    }
    const valid = detailedRules.filter((r) => r.count > 0);
    return {
      rules: valid.map((r) => ({
        unit: r.unit === "__ANY__" ? null : r.unit === "__EMPTY__" ? "" : r.unit,
        knowledgePoint:
          r.knowledgePoint === "__ANY__"
            ? null
            : r.knowledgePoint === "__EMPTY__"
              ? ""
              : r.knowledgePoint,
        type: r.type === "__ANY__" ? null : r.type,
        difficulty: r.difficulty === "__ANY__" ? null : r.difficulty,
        count: r.count,
        score: r.score || 2,
      })),
      ruleIds: valid.map((r) => r.id),
    };
  }, [mode, quickCounts, detailedRules]);

  const runPreview = useCallback(
    async (callbacks?: RunPreviewCallbacks): Promise<boolean> => {
      if (selectedBankIds.length === 0) {
        callbacks?.onNoBanks?.();
        toast({ type: "warning", title: "请先勾选至少一个来源题库" });
        return false;
      }
      const { rules, ruleIds } = buildRulesWithIds();
      if (mode !== "WHOLE" && rules.length === 0) {
        callbacks?.onNoRules?.();
        toast({ type: "warning", title: "请设置至少一条有效抽题数量" });
        return false;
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
            defaultScore: mode === "WHOLE" ? wholeScore : 2,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "抽题预览失败");
        }

        setLastRules(rules);
        setActiveRuleIds(ruleIds);
        setRuleResults(Array.isArray(json.data.ruleResults) ? json.data.ruleResults : []);
        setHasShortfall(Boolean(json.data.hasShortfall));
        setDuplicateRemoved(Number(json.data.duplicateRemoved ?? 0));

        const items = (json.data.items as ComposedPreviewItem[]).map((it, idx) => ({
          ...it,
          order: idx + 1,
        }));
        setPreviewItems(items);

        if (items.length === 0) {
          callbacks?.onEmpty?.();
          toast({ type: "error", title: "当前条件下未能抽出题目，请调整规则" });
          return false;
        }

        const totalCount = Number(json.data.totalCount ?? items.length);
        const total = Number(json.data.totalScore ?? 0);
        toast({
          type: "success",
          title: `已抽出 ${totalCount} 道题（总分 ${total} 分）`,
        });
        callbacks?.onSuccess?.({ totalCount, totalScore: total });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "抽题预览失败";
        callbacks?.onError?.(msg);
        toast({ type: "error", title: msg });
        return false;
      } finally {
        setPreviewBusy(false);
      }
    },
    [selectedBankIds, buildRulesWithIds, mode, wholeScore, toast],
  );

  const replaceOne = useCallback(
    async (idx: number) => {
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
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "暂无可替换题目");
        }

        setPreviewItems((prev) => {
          const next = prev.slice();
          next[idx] = {
            ...json.data,
            order: item.order,
            score: item.score,
            ruleIndex: item.ruleIndex,
          };
          return next;
        });
        toast({ type: "success", title: `第 ${idx + 1} 题已替换为新题` });
      } catch (err) {
        toast({
          type: "error",
          title: err instanceof Error ? err.message : "换题失败",
        });
      } finally {
        setReplacingIdx(null);
      }
    },
    [previewItems, lastRules, selectedBankIds, toast],
  );

  const handleReorderPreview = useCallback((next: ComposedPreviewItem[]) => {
    setPreviewItems(next.map((it, idx) => ({ ...it, order: idx + 1 })));
  }, []);

  const handleKeyboardMove = useCallback(
    (idx: number, delta: -1 | 1) => {
      const target = idx + delta;
      if (target < 0 || target >= previewItems.length) return;
      const next = previewItems.slice();
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      handleReorderPreview(next);
    },
    [previewItems, handleReorderPreview],
  );

  const updateItemScore = useCallback((idx: number, score: number) => {
    setPreviewItems((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const next = prev.slice();
      next[idx] = { ...target, score };
      return next;
    });
  }, []);

  const removeItem = useCallback(
    (idx: number) => {
      setPreviewItems((prev) =>
        prev.filter((_, i) => i !== idx).map((it, orderIdx) => ({ ...it, order: orderIdx + 1 })),
      );
    },
    [],
  );

  const setQuickEntry = useCallback(
    (type: QType, patch: Partial<{ count: number; score: number }>) => {
      setQuickCounts((prev) => ({
        ...prev,
        [type]: { ...prev[type], ...patch },
      }));
    },
    [],
  );

  const addDetailedRule = useCallback(() => {
    const id = `rule-${ruleSeqRef.current++}`;
    setDetailedRules((prev) => [
      ...prev,
      {
        id,
        unit: "__ANY__",
        knowledgePoint: "__ANY__",
        type: "__ANY__",
        difficulty: "__ANY__",
        count: 5,
        score: 2,
      },
    ]);
  }, []);

  const updateDetailedRule = useCallback((id: string, patch: Partial<RuleDraft>) => {
    setDetailedRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const removeDetailedRule = useCallback((id: string) => {
    setDetailedRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const totalScore = useMemo(
    () => Math.round(previewItems.reduce((s, it) => s + it.score, 0) * 100) / 100,
    [previewItems],
  );

  const typeCountsInPreview = useMemo(() => {
    const map = new Map<QType, number>();
    for (const it of previewItems) {
      map.set(it.type, (map.get(it.type) ?? 0) + 1);
    }
    return QUESTION_TYPES.map((t) => ({ type: t, count: map.get(t) ?? 0 })).filter(
      (x) => x.count > 0,
    );
  }, [previewItems]);

  const ruleResultByRuleId = useMemo(() => {
    const map = new Map<string, ResolvedRule>();
    activeRuleIds.forEach((id, idx) => {
      const r = ruleResults[idx];
      if (r) map.set(id, r);
    });
    return map;
  }, [activeRuleIds, ruleResults]);

  const unitSelectOptions = useMemo(
    () => [
      { value: "__ANY__", label: "不限单元" },
      ...(dims?.units ?? []).map((u) => ({
        value: u.value === "" ? "__EMPTY__" : u.value,
        label: `${u.value || "未标注"} (${u.count})`,
      })),
    ],
    [dims],
  );

  const kpSelectOptions = useMemo(
    () => [
      { value: "__ANY__", label: "不限知识点" },
      ...(dims?.knowledgePoints ?? []).map((kp) => ({
        value: kp.value === "" ? "__EMPTY__" : kp.value,
        label: `${kp.value || "未标注"} (${kp.count})`,
      })),
    ],
    [dims],
  );

  const blueprint = useMemo(
    () => ({
      mode,
      bankIds: selectedBankIds,
      rules: lastRules,
    }),
    [mode, selectedBankIds, lastRules],
  );

  return {
    banks,
    bankSubjectFilter,
    setBankSubjectFilter,
    bankSearch,
    setBankSearch,
    selectedBankIds,
    filteredBanks,
    selectedBanksList,
    dims,
    dimsLoading,
    toggleBank,

    mode,
    setMode,
    wholeScore,
    setWholeScore,
    quickCounts,
    setQuickEntry,
    detailedRules,
    addDetailedRule,
    updateDetailedRule,
    removeDetailedRule,

    previewItems,
    totalScore,
    typeCountsInPreview,
    ruleResultByRuleId,
    unitSelectOptions,
    kpSelectOptions,
    hasShortfall,
    duplicateRemoved,
    previewBusy,
    replacingIdx,
    blueprint,

    runPreview,
    replaceOne,
    handleReorderPreview,
    handleKeyboardMove,
    updateItemScore,
    removeItem,
  };
}

export type CrossBankComposerState = ReturnType<typeof useCrossBankComposer>;
