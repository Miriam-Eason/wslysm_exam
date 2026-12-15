"use client";

import { useState } from "react";
import { GripVertical, Plus, RefreshCw, Sparkles, Trash2, X } from "lucide-react";
import { useDragControls, useMotionValue, useReducedMotion } from "motion/react";
import { Reorder } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import type { SubjectOption } from "@/components/teacher/banks/types";
import { deriveFilterSubjectsFromItems } from "@/lib/subject-display";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  QUESTION_TYPES,
  QUESTION_TYPE_LABELS,
  type Diff,
  type QType,
} from "@/lib/question";
import type { ComposeMode, ComposedPreviewItem } from "./types";
import type { CrossBankComposerState } from "./use-cross-bank-composer";
import styles from "./cross-bank-panels.module.css";

const settle = { bounceStiffness: 520, bounceDamping: 40 };

export function BankPickerPanel({
  composer,
  subjects: _unusedSubjects,
  title = "选择来源题库",
  onAfterSelect,
  compact = false,
}: {
  composer: CrossBankComposerState;
  subjects?: SubjectOption[];
  title?: string;
  onAfterSelect?: () => void;
  compact?: boolean;
}) {
  void _unusedSubjects;
  const {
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
  } = composer;

  const derivedFilter = deriveFilterSubjectsFromItems(banks);
  const filterOptions = [
    { value: "__ALL__", label: "全部科目" },
    ...derivedFilter.subjects.map((s) => ({ value: String(s.id), label: s.name })),
    ...(derivedFilter.hasUncategorized || bankSubjectFilter === "__NONE__"
      ? [{ value: "__NONE__", label: "未归类" }]
      : []),
  ];

  return (
    <div className={styles.stageStack} aria-label="来源题库">
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>{title}</h3>
        <span className={styles.panelMeta}>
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
              onClick={() => {
                toggleBank(b.id);
                onAfterSelect?.();
              }}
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
            options={filterOptions}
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
          <ScrollArea
            className={compact ? styles.bankScrollAreaCompact : styles.bankScrollArea}
            fade={14}
            label="来源题库列表"
          >
            {filteredBanks.map((b) => {
              const checked = selectedBankIds.includes(b.id);
              return (
                <div
                  key={b.id}
                  className={styles.bankCheckRow}
                  data-checked={checked ? "true" : undefined}
                  onClick={() => {
                    toggleBank(b.id);
                    onAfterSelect?.();
                  }}
                >
                  <div className={styles.bankCheckSlot} onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => {
                        toggleBank(b.id);
                        onAfterSelect?.();
                      }}
                      aria-label={`选择来源题库 ${b.name}`}
                    />
                  </div>
                  <div className={styles.bankRowInfo}>
                    <span className={styles.bankRowName}>{b.name}</span>
                    <div className={styles.bankRowMeta}>
                      {b.subject && (
                        <span className={styles.subjectLabel}>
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
}

export function ComposeRulesPanel({
  composer,
  title = "配置抽题方式与规则",
}: {
  composer: CrossBankComposerState;
  title?: string;
}) {
  const {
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
    dims,
    ruleResultByRuleId,
    unitSelectOptions,
    kpSelectOptions,
  } = composer;

  return (
    <div className={`${styles.stageStack} ${styles.segmentedWrap}`} aria-label="抽题方式与规则">
      <div className={styles.panelHeader}>
        <h3 className={styles.panelTitle}>{title}</h3>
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
        <div className={styles.wholeBlock}>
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
                    onValueChange={(v) => setQuickEntry(t, { count: v })}
                    min={0}
                    max={500}
                    step={1}
                    limitHint={false}
                  />
                  <NumberField
                    label="单题分值"
                    size="sm"
                    value={entry.score}
                    onValueChange={(v) => setQuickEntry(t, { score: v })}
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
                    onValueChange={(v) => updateDetailedRule(rule.id, { unit: v })}
                    options={unitSelectOptions}
                  />
                  <Select
                    label="知识点"
                    value={rule.knowledgePoint}
                    onValueChange={(v) => updateDetailedRule(rule.id, { knowledgePoint: v })}
                    options={kpSelectOptions}
                  />
                  <Select
                    label="题型"
                    value={rule.type}
                    onValueChange={(v) =>
                      updateDetailedRule(rule.id, { type: v as "__ANY__" | QType })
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
                      updateDetailedRule(rule.id, { difficulty: v as "__ANY__" | Diff })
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
                      onValueChange={(v) => updateDetailedRule(rule.id, { count: v })}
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
                      onValueChange={(v) => updateDetailedRule(rule.id, { score: v })}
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
                      onClick={() => removeDetailedRule(rule.id)}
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
            <Button type="button" variant="secondary" size="sm" onClick={addDetailedRule}>
              <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
              <span>添加一条规则</span>
            </Button>
          </div>
        </div>
      )}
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

export function ComposePreviewPanel({
  composer,
  onRerunPreview,
  onEmptyAction,
  emptyActionLabel = "返回配置规则",
}: {
  composer: CrossBankComposerState;
  onRerunPreview?: () => void;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
}) {
  const {
    selectedBankIds,
    previewItems,
    totalScore,
    typeCountsInPreview,
    hasShortfall,
    duplicateRemoved,
    previewBusy,
    replacingIdx,
    runPreview,
    replaceOne,
    handleReorderPreview,
    handleKeyboardMove,
    updateItemScore,
    removeItem,
  } = composer;

  return (
    <div className={styles.stageStack} aria-label="选题预览">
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
          onClick={() => {
            if (onRerunPreview) {
              onRerunPreview();
            } else {
              void runPreview();
            }
          }}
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
            onEmptyAction ? (
              <Button type="button" variant="secondary" onClick={onEmptyAction}>
                {emptyActionLabel}
              </Button>
            ) : undefined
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
                onScoreChange={(score) => updateItemScore(idx, score)}
                onReplace={() => void replaceOne(idx)}
                onRemove={() => removeItem(idx)}
                onKeyboardMove={handleKeyboardMove}
              />
            ))}
          </Reorder.Group>
        </ScrollArea>
      )}
    </div>
  );
}
