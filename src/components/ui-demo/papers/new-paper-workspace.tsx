"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  GripVertical,
  Info,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  AnimatePresence,
  Reorder,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { Alert } from "@/components/arc/alert/alert";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Stepper, type StepperStep } from "@/components/arc/stepper/stepper";
import { Textarea } from "@/components/arc/textarea/textarea";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { ArcDemoShell, MobileUserMenuButton } from "@/components/ui-demo/banks/arc-demo-shell";
import type { SubjectOption } from "@/components/ui-demo/banks/types";
import { demoRoutes } from "@/components/ui-demo/routes";
import { useMediaMatch } from "@/components/ui-demo/use-media-match";
import type { ComposeRule, ResolvedRule } from "@/lib/exam-compose";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  type Diff,
  type QType,
} from "@/lib/question";
import styles from "./new-paper-workspace.module.css";

export type ComposerBankOption = {
  id: number;
  name: string;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  ownerName: string;
  origin: "own" | "saved" | "shared";
  questionCount: number;
};

type ComposedPreviewItem = {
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

type ComposeMode = "WHOLE" | "QUICK" | "DETAILED";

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
  id: string;
  unit: string; // "__ANY__" | "__EMPTY__" | value
  knowledgePoint: string; // "__ANY__" | "__EMPTY__" | value
  type: "__ANY__" | QType;
  difficulty: "__ANY__" | Diff;
  count: number;
  score: number;
};

const settle = { bounceStiffness: 520, bounceDamping: 40 };

function FieldLabelWithTooltip({ label, tip }: { label: string; tip: string }) {
  return (
    <div className={styles.labelRow}>
      <span className={styles.fieldLabel}>{label}</span>
      <Tooltip content={tip} side="top">
        <button type="button" className={styles.helpIconBtn} aria-label={`${label}说明`}>
          <Info size={16} strokeWidth={1.75} aria-hidden={true} />
        </button>
      </Tooltip>
    </div>
  );
}

function PreviewReorderRow({
  item,
  index,
  total,
  replacing,
  onScoreChange,
  onReplace,
  onRemove,
  onKeyboardMove,
}: {
  item: ComposedPreviewItem;
  index: number;
  total: number;
  replacing: boolean;
  onScoreChange: (score: number) => void;
  onReplace: () => void;
  onRemove: () => void;
  onKeyboardMove: (idx: number, delta: -1 | 1) => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const y = useMotionValue(0);

  return (
    <Reorder.Item
      value={item}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragTransition={settle}
      style={{ y }}
      animate={{ scale: dragging && !reduced ? 1.01 : 1 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        if (reduced) y.jump(0);
      }}
      transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
      className={styles.previewItem}
      data-lifted={dragging ? "true" : undefined}
    >
      <div className={styles.previewItemWide}>
        <div className={styles.previewItemMain}>
          <div className={styles.previewTopLine}>
            <button
              type="button"
              className={styles.dragHandle}
              aria-label={`拖拽调整第 ${index + 1} 题顺序（可用上下方向键微调）`}
              onPointerDown={(e) => controls.start(e)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp" && index > 0) {
                  e.preventDefault();
                  onKeyboardMove(index, -1);
                } else if (e.key === "ArrowDown" && index < total - 1) {
                  e.preventDefault();
                  onKeyboardMove(index, 1);
                }
              }}
            >
              <GripVertical size={16} strokeWidth={1.75} aria-hidden={true} />
            </button>
            <span className={styles.itemOrder}>#{index + 1}</span>
            <span className={styles.itemMeta}>
              {QUESTION_TYPE_LABELS[item.type]} · {item.bankName}
              {item.unit ? ` · ${item.unit}` : ""}
            </span>
          </div>

          <p
            className={styles.itemStem}
            data-clamped={!expanded ? "true" : undefined}
            onClick={() => setExpanded((v) => !v)}
          >
            {item.stem}
          </p>
        </div>

        <div className={styles.itemControls}>
          <div className={styles.scoreInputGroup}>
            <div className={`${styles.scoreInput} arcSrLabelField`}>
              <Input
                label={`第 ${index + 1} 题分值`}
                type="number"
                min={0.5}
                max={100}
                step={0.5}
                value={String(item.score)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val) && val >= 0.5 && val <= 100) {
                    onScoreChange(val);
                  }
                }}
              />
            </div>
            <span>分</span>
          </div>

          <div className={styles.itemActionGroup}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={replacing}
              onClick={onReplace}
            >
              <RefreshCw
                size={14}
                strokeWidth={1.75}
                className={replacing ? styles.spinIcon : undefined}
                aria-hidden={true}
              />
              <span>换一题</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`移除第 ${index + 1} 题`}
              onClick={onRemove}
            >
              <Trash2 size={14} strokeWidth={1.75} aria-hidden={true} />
            </Button>
          </div>
        </div>
      </div>
    </Reorder.Item>
  );
}

export function NewPaperWorkspace({
  userName,
  userUsername,
  isAdmin,
  banks,
  subjects,
}: {
  userName: string;
  userUsername: string;
  isAdmin: boolean;
  banks: ComposerBankOption[];
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  // 向导步骤（桌面 0..3；移动端配置页签 0..2 + 预览页签）
  const [currentStep, setCurrentStep] = useState<0 | 1 | 2 | 3>(0);
  const [stepErrors, setStepErrors] = useState<Record<number, string | undefined>>({});

  // 1. 基本信息
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [subjectMenuOpen, setSubjectMenuOpen] = useState(false);
  const [visibility, setVisibility] = useState<"DEPARTMENT" | "PRIVATE">("DEPARTMENT");

  // 2. 来源题库
  const [bankSubjectFilter, setBankSubjectFilter] = useState("__ALL__");
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankIds, setSelectedBankIds] = useState<number[]>([]);
  const [dims, setDims] = useState<DimResponse | null>(null);
  const [dimsLoading, setDimsLoading] = useState(false);

  // 3. 抽题规则
  const [mode, setMode] = useState<ComposeMode>("QUICK");
  const [wholeScore, setWholeScore] = useState(2);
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

  // 4. 预览与保存状态
  const [lastRules, setLastRules] = useState<ComposeRule[]>([]);
  const [ruleResults, setRuleResults] = useState<ResolvedRule[]>([]);
  const [activeRuleIds, setActiveRuleIds] = useState<string[]>([]);
  const [previewItems, setPreviewItems] = useState<ComposedPreviewItem[]>([]);
  const [hasShortfall, setHasShortfall] = useState(false);
  const [duplicateRemoved, setDuplicateRemoved] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // 移动端标签页（config / preview）
  const [mobileTab, setMobileTab] = useState<"config" | "preview">("config");

  const subjectWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (subjectWrapRef.current && !subjectWrapRef.current.contains(e.target as Node)) {
        setSubjectMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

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

  function toggleBank(id: number) {
    const next = selectedBankIds.includes(id)
      ? selectedBankIds.filter((x) => x !== id)
      : [...selectedBankIds, id];
    setSelectedBankIds(next);
    setPreviewItems([]);
    setRuleResults([]);
    setHasShortfall(false);
    setDuplicateRemoved(0);
    if (next.length === 0) {
      setDims(null);
      setDimsLoading(false);
    } else {
      setDimsLoading(true);
      setStepErrors((prev) => ({ ...prev, 1: undefined }));
    }
  }

  function handleNextStep() {
    if (currentStep === 0) {
      if (!name.trim()) {
        setStepErrors((prev) => ({ ...prev, 0: "请先填写试卷名称" }));
        toast({ type: "warning", title: "请先填写试卷名称" });
        return;
      }
      setStepErrors((prev) => ({ ...prev, 0: undefined }));
      setCurrentStep(1);
      return;
    }
    if (currentStep === 1) {
      if (selectedBankIds.length === 0) {
        setStepErrors((prev) => ({ ...prev, 1: "请至少勾选一个来源题库" }));
        toast({ type: "warning", title: "请至少勾选一个来源题库" });
        return;
      }
      setStepErrors((prev) => ({ ...prev, 1: undefined }));
      setCurrentStep(2);
    }
  }

  function handlePrevStep() {
    if (currentStep === 3) {
      setStepErrors((prev) => ({ ...prev, 3: undefined }));
      setCurrentStep(2);
    } else if (currentStep === 2) {
      setStepErrors((prev) => ({ ...prev, 2: undefined }));
      setCurrentStep(1);
    } else if (currentStep === 1) {
      setStepErrors((prev) => ({ ...prev, 1: undefined }));
      setCurrentStep(0);
    }
  }

  function handleStepSelect(index: number) {
    if (index === 0 || index === 1 || index === 2 || index === 3) {
      setStepErrors((prev) => ({ ...prev, [index]: undefined }));
      setCurrentStep(index);
    }
  }

  function buildRulesWithIds(): { rules: ComposeRule[]; ruleIds: string[] } {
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
  }

  async function runPreview() {
    if (selectedBankIds.length === 0) {
      setStepErrors((prev) => ({ ...prev, 1: "请至少勾选一个来源题库" }));
      setCurrentStep(1);
      toast({ type: "warning", title: "请先勾选至少一个来源题库" });
      return;
    }
    const { rules, ruleIds } = buildRulesWithIds();
    if (mode !== "WHOLE" && rules.length === 0) {
      setStepErrors((prev) => ({ ...prev, 2: "请设置至少一条有效抽题数量" }));
      toast({ type: "warning", title: "请设置至少一条有效抽题数量" });
      return;
    }

    setPreviewBusy(true);
    setFormError(null);
    setStepErrors((prev) => ({ ...prev, 2: undefined }));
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
        setStepErrors((prev) => ({ ...prev, 2: "当前条件下未能抽出题目，请调整规则" }));
        toast({ type: "error", title: "当前条件下未能抽出题目，请调整规则" });
      } else {
        toast({
          type: "success",
          title: `已抽出 ${json.data.totalCount} 道题（总分 ${json.data.totalScore} 分）`,
        });
        if (isDesktop) {
          setCurrentStep(3);
        } else {
          setMobileTab("preview");
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "抽题预览失败";
      setStepErrors((prev) => ({ ...prev, 2: msg }));
      toast({ type: "error", title: msg });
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
  }

  function handleReorderPreview(next: ComposedPreviewItem[]) {
    setPreviewItems(next.map((it, idx) => ({ ...it, order: idx + 1 })));
  }

  function handleKeyboardMove(idx: number, delta: -1 | 1) {
    const target = idx + delta;
    if (target < 0 || target >= previewItems.length) return;
    const next = previewItems.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    handleReorderPreview(next);
  }

  const totalScore =
    Math.round(previewItems.reduce((s, it) => s + it.score, 0) * 100) / 100;

  async function handleSavePaper() {
    if (!name.trim()) {
      setFormError("请输入试卷名称");
      setStepErrors((prev) => ({ ...prev, 0: "请输入试卷名称" }));
      setCurrentStep(0);
      if (!isDesktop) setMobileTab("config");
      toast({ type: "warning", title: "请输入试卷名称" });
      return;
    }
    if (previewItems.length === 0) {
      setFormError("请先从题库抽题预览至少 1 道题目");
      if (selectedBankIds.length === 0) {
        setStepErrors((prev) => ({ ...prev, 1: "请至少勾选一个来源题库" }));
        setCurrentStep(1);
      } else {
        setStepErrors((prev) => ({ ...prev, 2: "请先生成抽题预览" }));
        setCurrentStep(2);
      }
      if (!isDesktop) setMobileTab("config");
      toast({ type: "warning", title: "请先生成抽题预览" });
      return;
    }

    setSaveBusy(true);
    setFormError(null);
    try {
      const res = await fetch("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          subjectId,
          subjectName: subjectName.trim() || null,
          visibility,
          questions: previewItems.map((it) => ({
            questionId: it.questionId,
            score: it.score,
          })),
          blueprint: {
            mode,
            bankIds: selectedBankIds,
            rules: lastRules,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "保存试卷失败");
      }

      const createdId = json.data.id;
      toast({
        type: "success",
        title: "标准试卷已创建",
        description: `共 ${previewItems.length} 题，总分 ${totalScore} 分。`,
        action: {
          label: "编排详情",
          onClick: () => router.push(demoRoutes.paperDetail(createdId)),
        },
      });
      router.push(demoRoutes.papers());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "保存失败，请重试";
      setFormError(msg);
      toast({ type: "error", title: msg });
      setSaveBusy(false);
    }
  }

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

  const subjectQuery = subjectName.trim().toLowerCase();
  const matchedSubjects = subjects.filter((s) =>
    !subjectQuery ? true : s.name.toLowerCase().includes(subjectQuery),
  );
  const exactSubjectMatch = subjects.find((s) => s.name.toLowerCase() === subjectQuery);

  const unitSelectOptions = [
    { value: "__ANY__", label: "不限单元" },
    ...(dims?.units ?? []).map((u) => ({
      value: u.value === "" ? "__EMPTY__" : u.value,
      label: `${u.value || "未标注"} (${u.count})`,
    })),
  ];

  const kpSelectOptions = [
    { value: "__ANY__", label: "不限知识点" },
    ...(dims?.knowledgePoints ?? []).map((kp) => ({
      value: kp.value === "" ? "__EMPTY__" : kp.value,
      label: `${kp.value || "未标注"} (${kp.count})`,
    })),
  ];

  const allFourSteps: StepperStep[] = [
    {
      id: "info",
      label: "试卷信息",
      description: name.trim()
        ? `${name.trim()} · ${subjectName.trim() || "未归类"} · ${visibility === "DEPARTMENT" ? "系部共享" : "私有"}`
        : "填写名称、科目与共享范围",
      error: stepErrors[0],
    },
    {
      id: "banks",
      label: "来源题库",
      description:
        selectedBankIds.length > 0
          ? `已选 ${selectedBankIds.length} 个题库 · 可用 ${dims ? dims.total : "…"} 题`
          : "勾选一个或多个来源题库",
      error: stepErrors[1],
    },
    {
      id: "rules",
      label: "抽题规则",
      description:
        previewItems.length > 0
          ? `${mode === "WHOLE" ? "整库全选" : mode === "QUICK" ? "按题型快捷" : "按单元明细"} · 已抽 ${previewItems.length} 题`
          : "配置抽题模式并生成预览",
      error: stepErrors[2],
    },
    {
      id: "preview",
      label: "预览与保存",
      description:
        previewItems.length > 0
          ? `共 ${previewItems.length} 题 · 总分 ${totalScore} 分`
          : "调序改分、单题换题并保存",
      error: stepErrors[3],
    },
  ];

  const step0Content = (
    <div className={styles.stepStageStack} aria-label="试卷信息">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>填写试卷基本信息</h2>
      </div>

      <div className={styles.formGrid}>
        <Input
          label="试卷名称"
          value={name}
          onChange={(e) => {
            const val = e.target.value;
            setName(val);
            if (val.trim()) setStepErrors((prev) => ({ ...prev, 0: undefined }));
          }}
          placeholder="例：2026秋季中式烹调期中标准卷A"
          maxLength={100}
          required
          disabled={saveBusy}
        />

        <div className={styles.fieldBlock} ref={subjectWrapRef}>
          <FieldLabelWithTooltip
            label="所属科目"
            tip="输入关键词选择系部科目，或直接输入新名称自动创建归类。"
          />
          <div className={`${styles.subjectField} arcSrLabelField`}>
            <Input
              label="所属科目"
              value={subjectName}
              onFocus={() => setSubjectMenuOpen(true)}
              onChange={(e) => {
                const val = e.target.value;
                setSubjectName(val);
                const found = subjects.find(
                  (s) => s.name.toLowerCase() === val.trim().toLowerCase(),
                );
                setSubjectId(found ? found.id : null);
                setSubjectMenuOpen(true);
              }}
              placeholder="选择或输入科目名称"
              disabled={saveBusy}
            />

            {subjectMenuOpen &&
              (matchedSubjects.length > 0 || (subjectQuery && !exactSubjectMatch)) && (
                <div className={styles.subjectMenu} role="listbox" aria-label="可选科目">
                  {matchedSubjects.map((s) => {
                    const selected = subjectId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-selected={selected ? "true" : undefined}
                        className={styles.subjectOption}
                        onClick={() => {
                          setSubjectId(s.id);
                          setSubjectName(s.name);
                          setSubjectMenuOpen(false);
                        }}
                      >
                        <span className={styles.subjectOptionLabel}>
                          <span
                            className={styles.dot6}
                            style={{ backgroundColor: s.color }}
                            aria-hidden="true"
                          />
                          <span>{s.name}</span>
                        </span>
                        {selected && <Check size={14} strokeWidth={1.75} aria-hidden={true} />}
                      </button>
                    );
                  })}

                  {subjectQuery && !exactSubjectMatch && (
                    <button
                      type="button"
                      className={`${styles.subjectOption} ${styles.createSubjectOption}`}
                      onClick={() => {
                        setSubjectId(null);
                        setSubjectMenuOpen(false);
                      }}
                    >
                      <span className={styles.subjectOptionLabel}>
                        <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
                        <span>新建科目「{subjectName.trim()}」</span>
                      </span>
                    </button>
                  )}
                </div>
              )}
          </div>
        </div>

        <Textarea
          label="试卷说明（可选）"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="填写考试范围或注意事项"
          rows={3}
          maxLength={500}
          disabled={saveBusy}
        />

        <div className={`${styles.fieldBlock} ${styles.segmentedWrap}`}>
          <FieldLabelWithTooltip
            label="系部共享可见性"
            tip="共享后，同系部教师可只读引用或复制本试卷；私有仅自己可见。"
          />
          <SegmentedControl
            label="系部共享可见性"
            fullWidth
            value={visibility}
            onValueChange={(v) => setVisibility(v as "DEPARTMENT" | "PRIVATE")}
            options={[
              { value: "DEPARTMENT", label: "系部共享" },
              { value: "PRIVATE", label: "仅自己私有" },
            ]}
          />
        </div>
      </div>
    </div>
  );

  const step1Content = (
    <div className={styles.stepStageStack} aria-label="来源题库">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>选择来源题库</h2>
        <span className={styles.stepMeta}>
          已选 {selectedBankIds.length} 个题库
          {dimsLoading
            ? " · 统计库存中…"
            : dims
              ? ` · 去重可用 ${dims.total} 题${dims.duplicateRemoved > 0 ? `（已去重 ${dims.duplicateRemoved}）` : ""}`
              : ""}
        </span>
      </div>

      {selectedBanksList.length > 0 && (
        <div className={styles.selectedChips} aria-label="已选题库">
          {selectedBanksList.map((b) => (
            <button
              key={b.id}
              type="button"
              className={styles.selectedChip}
              onClick={() => toggleBank(b.id)}
              aria-label={`移除题库 ${b.name}`}
            >
              <span className={styles.selectedChipText}>{b.name}</span>
              <X size={12} strokeWidth={1.75} aria-hidden={true} />
            </button>
          ))}
        </div>
      )}

      <div className={styles.bankFilterBar}>
        <div className={`${styles.bankSubjectSelect} arcSrLabelField`}>
          <Select
            label="按科目筛选题库"
            value={bankSubjectFilter}
            onValueChange={setBankSubjectFilter}
            options={[
              { value: "__ALL__", label: "全部科目" },
              ...subjects.map((s) => ({ value: String(s.id), label: s.name })),
              { value: "__NONE__", label: "未归类" },
            ]}
          />
        </div>
        <div className={`${styles.bankSearchWrap} arcSrLabelField`}>
          <SearchField
            label="搜索来源题库"
            placeholder="筛选题库名、科目或教师"
            value={bankSearch}
            onValueChange={setBankSearch}
          />
        </div>
      </div>

      <div className={styles.bankScrollBox}>
        {filteredBanks.length === 0 ? (
          <p className={styles.bankEmpty}>
            暂无匹配题库，可先在题库管理中新建或收藏系部共享题库。
          </p>
        ) : (
          <ScrollArea className={styles.bankScrollArea} fade={14} label="来源题库列表">
            {filteredBanks.map((b) => {
              const checked = selectedBankIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={styles.bankCheckRow}
                  data-checked={checked ? "true" : undefined}
                  onClick={() => toggleBank(b.id)}
                >
                  <div className={styles.bankCheckSlot} onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleBank(b.id)}
                      aria-label={`选择来源题库 ${b.name}`}
                    />
                  </div>
                  <div className={styles.bankRowInfo}>
                    <span className={styles.bankRowName}>{b.name}</span>
                    <div className={styles.bankRowMeta}>
                      {b.subject && (
                        <span className={styles.subjectOptionLabel}>
                          <span
                            className={styles.dot6}
                            style={{ backgroundColor: b.subjectColor ?? "var(--accent)" }}
                            aria-hidden="true"
                          />
                          <span>{b.subject}</span>
                        </span>
                      )}
                      {!b.subject && <span>未归类</span>}
                      <span>·</span>
                      <span>{b.questionCount} 题</span>
                      {b.origin === "saved" && (
                        <>
                          <span>·</span>
                          <span>引用（{b.ownerName}）</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </ScrollArea>
        )}
      </div>
    </div>
  );

  const step2Content = (
    <div className={`${styles.stepStageStack} ${styles.segmentedWrap}`} aria-label="抽题方式与规则">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>配置抽题方式与规则</h2>
        <SegmentedControl
          label="抽题模式"
          value={mode}
          onValueChange={(v) => setMode(v as ComposeMode)}
          options={[
            { value: "WHOLE", label: "整库全选" },
            { value: "QUICK", label: "按题型快捷" },
            { value: "DETAILED", label: "按单元明细" },
          ]}
        />
      </div>

      {mode === "WHOLE" && (
        <div className={styles.fieldBlock}>
          <p className={styles.modeDesc}>
            将纳入所选题库去重后的全部题目，生成预览后仍可逐题调整分值、换题或移除。
          </p>
          <div className={`${styles.ruleNumberSlot} ${styles.numberFull}`}>
            <NumberField
              label="默认每题分值"
              size="sm"
              value={wholeScore}
              onValueChange={setWholeScore}
              min={0.5}
              max={100}
              step={0.5}
              suffix=" 分"
            />
          </div>
        </div>
      )}

      {mode === "QUICK" && (
        <div className={styles.quickGrid}>
          {QUESTION_TYPES.map((t) => {
            const avail = dims?.types.find((x) => x.value === t)?.count ?? null;
            const entry = quickCounts[t];
            const overAvail = avail !== null && entry.count > avail;
            return (
              <div key={t} className={styles.quickCard}>
                <div className={styles.quickCardHead}>
                  <span className={styles.quickCardTitle}>{QUESTION_TYPE_LABELS[t]}</span>
                  {avail !== null && (
                    <span className={styles.quickCardAvail}>可用 {avail} 题</span>
                  )}
                </div>
                <div className={`${styles.quickInputs} ${styles.numberFull}`}>
                  <NumberField
                    label="题数"
                    size="sm"
                    value={entry.count}
                    onValueChange={(v) =>
                      setQuickCounts((prev) => ({
                        ...prev,
                        [t]: { ...prev[t], count: v },
                      }))
                    }
                    min={0}
                    max={500}
                    step={1}
                    limitHint={false}
                  />
                  <NumberField
                    label="单题分值"
                    size="sm"
                    value={entry.score}
                    onValueChange={(v) =>
                      setQuickCounts((prev) => ({
                        ...prev,
                        [t]: { ...prev[t], score: v },
                      }))
                    }
                    min={0.5}
                    max={100}
                    step={0.5}
                    suffix=" 分"
                    limitHint={false}
                  />
                </div>
                {overAvail && (
                  <p className={styles.shortfallHint}>
                    库存仅 {avail} 题，抽题时将按最大可用数量抽取
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {mode === "DETAILED" && (
        <div className={styles.detailedList}>
          {detailedRules.map((rule) => {
            const resultInfo = ruleResultByRuleId.get(rule.id);
            const ruleShortfall = resultInfo && resultInfo.shortfall > 0 ? resultInfo : null;
            return (
              <div key={rule.id} className={styles.ruleCard}>
                <div className={styles.ruleGrid}>
                  <Select
                    label="单元"
                    value={rule.unit}
                    onValueChange={(v) =>
                      setDetailedRules((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, unit: v } : r)),
                      )
                    }
                    options={unitSelectOptions}
                  />
                  <Select
                    label="知识点"
                    value={rule.knowledgePoint}
                    onValueChange={(v) =>
                      setDetailedRules((prev) =>
                        prev.map((r) => (r.id === rule.id ? { ...r, knowledgePoint: v } : r)),
                      )
                    }
                    options={kpSelectOptions}
                  />
                  <Select
                    label="题型"
                    value={rule.type}
                    onValueChange={(v) =>
                      setDetailedRules((prev) =>
                        prev.map((r) =>
                          r.id === rule.id ? { ...r, type: v as "__ANY__" | QType } : r,
                        ),
                      )
                    }
                    options={[
                      { value: "__ANY__", label: "不限题型" },
                      ...QUESTION_TYPES.map((t) => ({
                        value: t,
                        label: QUESTION_TYPE_LABELS[t],
                      })),
                    ]}
                  />
                  <Select
                    label="难度"
                    value={rule.difficulty}
                    onValueChange={(v) =>
                      setDetailedRules((prev) =>
                        prev.map((r) =>
                          r.id === rule.id ? { ...r, difficulty: v as "__ANY__" | Diff } : r,
                        ),
                      )
                    }
                    options={[
                      { value: "__ANY__", label: "不限难度" },
                      ...DIFFICULTIES.map((d) => ({
                        value: d,
                        label: DIFFICULTY_LABELS[d],
                      })),
                    ]}
                  />
                </div>

                <div className={`${styles.ruleBottomRow} ${styles.numberFull}`}>
                  <div className={styles.ruleNumberSlot}>
                    <NumberField
                      label="抽题数"
                      size="sm"
                      value={rule.count}
                      onValueChange={(v) =>
                        setDetailedRules((prev) =>
                          prev.map((r) => (r.id === rule.id ? { ...r, count: v } : r)),
                        )
                      }
                      min={1}
                      max={500}
                      step={1}
                      limitHint={false}
                    />
                  </div>
                  <div className={styles.ruleNumberSlot}>
                    <NumberField
                      label="单题分值"
                      size="sm"
                      value={rule.score}
                      onValueChange={(v) =>
                        setDetailedRules((prev) =>
                          prev.map((r) => (r.id === rule.id ? { ...r, score: v } : r)),
                        )
                      }
                      min={0.5}
                      max={100}
                      step={0.5}
                      suffix=" 分"
                      limitHint={false}
                    />
                  </div>
                  <div className={styles.ruleDeleteSlot}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={detailedRules.length <= 1}
                      aria-label="删除该条规则"
                      onClick={() =>
                        setDetailedRules((prev) => prev.filter((r) => r.id !== rule.id))
                      }
                    >
                      <Trash2 size={14} strokeWidth={1.75} aria-hidden={true} />
                    </Button>
                  </div>
                </div>

                {ruleShortfall && (
                  <p className={styles.shortfallHint}>
                    库存不足：目标 {ruleShortfall.requested} 题，实际可用 {ruleShortfall.taken} 题
                  </p>
                )}
              </div>
            );
          })}

          <div className={styles.ruleFooterActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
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
              }}
            >
              <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
              <span>添加一条规则</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  const previewContent = (
    <div className={styles.stepStageStack} aria-label="选题预览">
      <div className={styles.previewTopStrip}>
        <div className={styles.previewStatsCluster}>
          <div className={styles.previewSummaryGrid}>
            <div className={styles.summaryStat}>
              <AnimatedCounter label="已抽题数" value={previewItems.length} suffix=" 题" />
            </div>
            <div className={styles.summaryStat}>
              <AnimatedCounter
                label="试卷总分"
                value={totalScore}
                decimals={totalScore % 1 === 0 ? 0 : 1}
                suffix=" 分"
              />
            </div>
          </div>

          {typeCountsInPreview.length > 0 && (
            <div className={styles.typeBreakdown}>
              {typeCountsInPreview.map((item, idx) => (
                <span key={item.type}>
                  {idx > 0 ? "· " : ""}
                  {QUESTION_TYPE_LABELS[item.type]} {item.count}
                </span>
              ))}
              {duplicateRemoved > 0 && <span>· 跨库已去重 {duplicateRemoved} 题</span>}
            </div>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={previewBusy}
          disabled={previewBusy || selectedBankIds.length === 0}
          onClick={runPreview}
        >
          <RefreshCw size={14} strokeWidth={1.75} aria-hidden={true} />
          <span>重新抽题</span>
        </Button>
      </div>

      {hasShortfall && (
        <Alert tone="warning" title="部分规则库存不足">
          已按当前题库最大可用题数抽取，可回退调整规则或使用右侧「换一题」。
        </Alert>
      )}

      {previewItems.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="等待生成选题预览"
          description="请先完成来源题库与抽题规则配置并生成预览。"
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setCurrentStep(selectedBankIds.length === 0 ? 1 : 2);
                if (!isDesktop) setMobileTab("config");
              }}
            >
              返回配置规则
            </Button>
          }
        />
      ) : (
        <ScrollArea className={styles.previewScrollArea} fade={14} label="预览题目列表">
          <Reorder.Group
            axis="y"
            values={previewItems}
            onReorder={handleReorderPreview}
            className={styles.previewList}
          >
            {previewItems.map((it, idx) => (
              <PreviewReorderRow
                key={it.questionId}
                item={it}
                index={idx}
                total={previewItems.length}
                replacing={replacingIdx === idx}
                onScoreChange={(score) => {
                  setPreviewItems((prev) => {
                    const next = prev.slice();
                    next[idx] = { ...it, score };
                    return next;
                  });
                }}
                onReplace={() => void replaceOne(idx)}
                onRemove={() =>
                  handleReorderPreview(previewItems.filter((_, i) => i !== idx))
                }
                onKeyboardMove={handleKeyboardMove}
              />
            ))}
          </Reorder.Group>
        </ScrollArea>
      )}
    </div>
  );

  const stepPanels = [step0Content, step1Content, step2Content, previewContent] as const;
  const mobileStepIndex = Math.min(currentStep, 2) as 0 | 1 | 2;

  const headerStatusText =
    previewItems.length > 0
      ? `已抽 ${previewItems.length} 题 · 总分 ${totalScore} 分`
      : selectedBankIds.length > 0
        ? `已选 ${selectedBankIds.length} 个来源题库`
        : `步骤 ${currentStep + 1} / 4`;

  return (
    <ArcDemoShell
      userName={userName}
      userUsername={userUsername}
      isAdmin={isAdmin}
      activeNav="papers"
      legacyHref="/teacher/papers/new"
      mobileNavOpen={false}
      onMobileNavOpenChange={() => {}}
      mobileBackHref={demoRoutes.papers()}
      mobileBackLabel="返回试卷管理"
      mobileBackRaised
    >
      <div className={styles.workspace}>
        {/* 桌面端：轻量面包屑 + 单一居中主舞台卡片 */}
        {isDesktop ? (
          <div className={styles.stageShell}>
            <div className={styles.desktopCrumbBar}>
              <Breadcrumb
                ariaLabel="试卷导航"
                items={[
                  { label: "试卷管理", href: demoRoutes.papers() },
                  { label: "新建标准试卷" },
                ]}
              />
            </div>

            <section className={styles.stageCard} aria-label="新建标准试卷向导">
              <header className={styles.stageHeader}>
                <h1 className={styles.stageTitle}>新建标准试卷</h1>
                <span className={styles.stageHeaderMeta}>{headerStatusText}</span>
              </header>

              <div className={styles.stageBody}>
                <aside className={styles.stageStepperCol} aria-label="组卷步骤">
                  <Stepper
                    orientation="vertical"
                    details="all"
                    current={currentStep}
                    onStepSelect={handleStepSelect}
                    steps={allFourSteps}
                    label="新建试卷步骤"
                  />
                </aside>

                <div className={styles.stageCanvasCol}>
                  <div className={styles.stageContent}>
                    {formError && (
                      <Alert tone="danger" title="请检查配置" onDismiss={() => setFormError(null)}>
                        {formError}
                      </Alert>
                    )}

                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={`desktop-step-${currentStep}`}
                        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          reduced
                            ? { opacity: 0, transition: { duration: 0 } }
                            : {
                                opacity: 0,
                                y: -4,
                                transition: {
                                  duration: motionTokens.duration.exit,
                                  ease: [...motionTokens.ease.exit],
                                },
                              }
                        }
                        transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
                      >
                        {stepPanels[currentStep]}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <footer className={styles.stageFooter}>
                    {currentStep > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={previewBusy || saveBusy}
                        onClick={handlePrevStep}
                      >
                        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
                        <span>上一步</span>
                      </Button>
                    )}

                    <div className={styles.stageFooterActions}>
                      {currentStep < 2 && (
                        <Button type="button" variant="primary" size="md" onClick={handleNextStep}>
                          <span>下一步</span>
                          <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />
                        </Button>
                      )}

                      {currentStep === 2 && (
                        <>
                          {previewItems.length > 0 && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="md"
                              onClick={() => setCurrentStep(3)}
                            >
                              <span>查看当前预览（{previewItems.length} 题）</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            loading={previewBusy}
                            disabled={previewBusy || selectedBankIds.length === 0}
                            onClick={runPreview}
                          >
                            <Sparkles size={16} strokeWidth={1.75} aria-hidden={true} />
                            <span>
                              {previewItems.length > 0 ? "重新预览并继续" : "生成预览并继续"}
                            </span>
                          </Button>
                        </>
                      )}

                      {currentStep === 3 && (
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          loading={saveBusy}
                          disabled={saveBusy || previewItems.length === 0}
                          onClick={handleSavePaper}
                        >
                          <Save size={16} strokeWidth={1.75} aria-hidden={true} />
                          <span>保存标准试卷</span>
                        </Button>
                      )}
                    </div>
                  </footer>
                </div>
              </div>
            </section>
          </div>
        ) : (
          /* 移动端：顶部固定返回 + 「配置规则 / 选题预览」双页签 */
          <>
            <header className={styles.mobilePageHeader}>
              <div className={styles.mobileHeaderBar}>
                <div className={styles.mobileHeaderLeft}>
                  <Link
                    href={demoRoutes.papers()}
                    className={styles.mobileBackLink}
                    aria-label="返回试卷管理"
                  >
                    <ArrowLeft size={18} strokeWidth={1.75} aria-hidden={true} />
                  </Link>
                  <h1 className={styles.mobileTitle}>新建标准试卷</h1>
                </div>
                <MobileUserMenuButton />
              </div>

              <div className={`${styles.mobileTabRow} ${styles.segmentedWrap}`}>
                <SegmentedControl
                  label="组卷视图"
                  fullWidth
                  value={mobileTab}
                  onValueChange={(v) => setMobileTab(v as "config" | "preview")}
                  options={[
                    { value: "config", label: "配置规则" },
                    {
                      value: "preview",
                      label: "选题预览",
                      accessory: previewItems.length,
                    },
                  ]}
                />
              </div>
            </header>

            <ScrollArea
              className={styles.mobileScrollArea}
              viewportClassName={styles.mobileScrollViewport}
              fade={16}
              label="组卷工作区"
            >
              {formError && (
                <div className={styles.mobileStepperBox}>
                  <Alert tone="danger" title="请检查配置" onDismiss={() => setFormError(null)}>
                    {formError}
                  </Alert>
                </div>
              )}

              {mobileTab === "config" ? (
                <>
                  <div className={styles.mobileStepperBox}>
                    <Stepper
                      orientation="horizontal"
                      details="current"
                      current={mobileStepIndex}
                      onStepSelect={handleStepSelect}
                      steps={allFourSteps.slice(0, 3)}
                      label="组卷配置步骤"
                    />
                  </div>
                  <div className={styles.mobileStepCard}>{stepPanels[mobileStepIndex]}</div>
                </>
              ) : (
                <div className={styles.mobileStepCard}>{previewContent}</div>
              )}
            </ScrollArea>
          </>
        )}
      </div>

      {/* 移动端底部固定主操作栏 */}
      {!isDesktop && (
        <div className={styles.mobileBottomBar}>
          {mobileTab === "config" ? (
            <>
              <div className={styles.mobileBottomSummary}>
                <span className={styles.mobileBottomPrimary}>
                  步骤 {mobileStepIndex + 1} / 3 · {allFourSteps[mobileStepIndex]?.label}
                </span>
                <span className={styles.mobileBottomSub}>
                  {mobileStepIndex === 0
                    ? name.trim() || "请填写试卷名称"
                    : mobileStepIndex === 1
                      ? dimsLoading
                        ? "正在统计去重库存…"
                        : `已选 ${selectedBankIds.length} 库${dims ? ` · 可用 ${dims.total} 题` : ""}`
                      : previewItems.length > 0
                        ? `已抽 ${previewItems.length} 题 · ${totalScore} 分`
                        : "配置规则并生成预览"}
                </span>
              </div>
              <div className={styles.mobileBottomActions}>
                {mobileStepIndex > 0 && (
                  <Button type="button" variant="secondary" size="md" onClick={handlePrevStep}>
                    上一步
                  </Button>
                )}
                {mobileStepIndex < 2 ? (
                  <Button type="button" variant="primary" size="md" onClick={handleNextStep}>
                    <span>下一步</span>
                    <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    loading={previewBusy}
                    disabled={previewBusy || selectedBankIds.length === 0}
                    onClick={runPreview}
                  >
                    <Sparkles size={16} strokeWidth={1.75} aria-hidden={true} />
                    <span>{previewItems.length > 0 ? "重新抽题" : "生成预览"}</span>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className={styles.mobileBottomSummary}>
                <span className={styles.mobileBottomPrimary}>
                  共 {previewItems.length} 题 · {totalScore} 分
                </span>
                <span className={styles.mobileBottomSub}>
                  {previewItems.length > 0 ? "支持拖拽把手调整题序" : "请先返回配置并生成抽题"}
                </span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={saveBusy}
                disabled={saveBusy || previewItems.length === 0}
                onClick={handleSavePaper}
              >
                <Save size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>保存试卷</span>
              </Button>
            </>
          )}
        </div>
      )}
    </ArcDemoShell>
  );
}
