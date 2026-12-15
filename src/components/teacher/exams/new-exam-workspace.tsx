"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookOpen,
  CalendarClock,
  Check,
  Eye,
  FileSpreadsheet,
  ListChecks,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m, useLazyMount } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import { DatePicker } from "@/components/arc/date-picker/date-picker";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { RadioCards } from "@/components/arc/radio-cards/radio-cards";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { SearchField } from "@/components/arc/search-field/search-field";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Select } from "@/components/arc/select/select";
import { Stepper, type StepperStep } from "@/components/arc/stepper/stepper";
import { Switch } from "@/components/arc/switch/switch";
import { TimePicker } from "@/components/arc/time-picker/time-picker";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
import type { SubjectOption } from "@/components/teacher/banks/types";
import { teacherRoutes } from "@/components/teacher/routes";
import {
  BankPickerPanel,
  ComposePreviewPanel,
  ComposeRulesPanel,
} from "@/components/teacher/shared/cross-bank-panels";
import {
  FieldLabelWithTooltip,
  SubjectComboboxField,
} from "@/components/teacher/shared/subject-combobox-field";
import type { ComposerBankOption } from "@/components/teacher/shared/types";
import { useCrossBankComposer } from "@/components/teacher/shared/use-cross-bank-composer";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { QUESTION_TYPE_LABELS } from "@/lib/question";
import { deriveFilterSubjectsFromItems } from "@/lib/subject-display";
const PaperPreviewOverlay = dynamic(
  () =>
    import("./paper-preview-overlay").then((mod) => mod.PaperPreviewOverlay),
  { ssr: false },
);
import {
  buildPresetDeadlineDate,
  combineDeadlineToIso,
  formatDeadlineDisplay,
  isSameCalendarDay,
  type WizardClassOption,
  type WizardPaperOption,
} from "./types";
import styles from "./new-exam-workspace.module.css";

const RAIL_IDLE_MS = 5000;

type StepIndex = 0 | 1 | 2 | 3;

export function NewExamWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  banks,
  papers,
  classes,
  subjects,
  initialPaperId,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  banks: ComposerBankOption[];
  papers: WizardPaperOption[];
  classes: WizardClassOption[];
  subjects: SubjectOption[];
  initialPaperId?: number | null;
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const initialPaper = initialPaperId ? papers.find((p) => p.id === initialPaperId) ?? null : null;

  const [currentStep, setCurrentStep] = useState<StepIndex>(0);
  const [stepErrors, setStepErrors] = useState<Record<number, string | undefined>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Step 0: 基本信息与作答规则
  const [name, setName] = useState(initialPaper ? `${initialPaper.name}（测验）` : "");
  const [type, setType] = useState<"PRACTICE" | "EXAM">("PRACTICE");
  const initialPaperSubjectName = initialPaper?.subjectId
    ? subjects.find((s) => s.id === initialPaper.subjectId)?.name ?? initialPaper.subject ?? ""
    : initialPaper?.subject ?? "";
  const [subjectId, setSubjectId] = useState<number | null>(initialPaper?.subjectId ?? null);
  const [subjectName, setSubjectName] = useState(initialPaperSubjectName);
  const [deadlineDate, setDeadlineDate] = useState<Date | undefined>(undefined);
  const [deadlineTime, setDeadlineTime] = useState("23:59");
  const [todayBase, setTodayBase] = useState<Date | undefined>(undefined);
  const [enableTimeLimit, setEnableTimeLimit] = useState(true);
  const [timeLimitMin, setTimeLimitMin] = useState(45);
  const [allowRepeat, setAllowRepeat] = useState(true);
  const [repeatLimit, setRepeatLimit] = useState<number | null>(null);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  // Step 1: 试卷来源（轨道 A: 标准试卷 / 轨道 B: 跨库组卷）
  const [sourceType, setSourceType] = useState<"PAPER" | "BANKS">(
    initialPaper || papers.length > 0 ? "PAPER" : "BANKS",
  );
  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(initialPaper?.id ?? null);
  const [paperSubjectFilter, setPaperSubjectFilter] = useState("__ALL__");
  const [paperSearch, setPaperSearch] = useState("");
  const [previewPaper, setPreviewPaper] = useState<WizardPaperOption | null>(null);
  const [previewOverlayOpen, setPreviewOverlayOpen] = useState(false);
  const previewOverlayMounted = useLazyMount(previewOverlayOpen);

  const [trackBTab, setTrackBTab] = useState<"config" | "preview">("config");
  const composer = useCrossBankComposer({
    banks,
    initialMode: "QUICK",
    initialWholeScore: 2,
  });
  const [saveAsPaper, setSaveAsPaper] = useState(false);
  const [savePaperName, setSavePaperName] = useState("");

  // Step 2: 参与班级
  const [classIds, setClassIds] = useState<number[]>([]);
  const [classSearch, setClassSearch] = useState("");

  // 提交状态
  const [submitBusy, setSubmitBusy] = useState(false);

  // 移动端导航与悬浮栏状态
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileStepsOpen, setMobileStepsOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  const anyOverlayOpen = mobileNavOpen || mobileStepsOpen || previewOverlayOpen;

  useEffect(() => {
    const id = window.setTimeout(() => {
      setTodayBase(buildPresetDeadlineDate(0));
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyOverlayOpen, railActivityTick]);

  function wakeRail() {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }

  function handleMobileScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;
    setShowBackToTop(top > 180);

    if (anyOverlayOpen) return;
    if (delta > 8 && top > 24) {
      setRailCollapsed(true);
    } else if (delta < -8 || top <= 16) {
      setRailCollapsed(false);
      setRailActivityTick((t) => t + 1);
    }
  }

  function scrollToTop() {
    mobileScrollRef.current?.scrollTo({
      top: 0,
      behavior: reduced ? "auto" : "smooth",
    });
    wakeRail();
  }

  const selectedPaper = useMemo(
    () => papers.find((p) => p.id === selectedPaperId) ?? null,
    [papers, selectedPaperId],
  );

  const filteredPapers = useMemo(() => {
    const q = paperSearch.trim().toLowerCase();
    return papers.filter((p) => {
      if (paperSubjectFilter === "__NONE__" && (p.subjectId !== null || p.subject)) return false;
      if (paperSubjectFilter !== "__ALL__" && paperSubjectFilter !== "__NONE__") {
        if (String(p.subjectId ?? "") !== paperSubjectFilter) return false;
      }
      if (q) {
        const hay = `${p.name} ${p.subject ?? ""} ${p.ownerName}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [papers, paperSubjectFilter, paperSearch]);

  const filteredClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) => c.name.toLowerCase().includes(q));
  }, [classes, classSearch]);

  const selectedClasses = useMemo(
    () => classes.filter((c) => classIds.includes(c.id)),
    [classes, classIds],
  );

  const selectedStudentTotal = useMemo(
    () => selectedClasses.reduce((sum, c) => sum + c.studentCount, 0),
    [selectedClasses],
  );

  const paperFilterMeta = useMemo(() => deriveFilterSubjectsFromItems(papers), [papers]);

  function selectPaper(paper: WizardPaperOption) {
    setSelectedPaperId(paper.id);
    setStepErrors((prev) => ({ ...prev, 1: undefined }));
    if (subjectId === null && !subjectName.trim() && paper.subjectId !== null) {
      const matched = subjects.find((s) => s.id === paper.subjectId);
      setSubjectId(paper.subjectId);
      setSubjectName(matched?.name ?? paper.subject ?? "");
    }
  }

  function toggleClass(id: number) {
    setClassIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      if (next.length > 0) {
        setStepErrors((prevErr) => ({ ...prevErr, 2: undefined }));
      }
      return next;
    });
  }

  function validateStep(step: StepIndex): string | null {
    if (step === 0) {
      if (!name.trim()) return "请先填写考试或练习名称";
      return null;
    }
    if (step === 1) {
      if (sourceType === "PAPER") {
        if (selectedPaperId === null) return "请先选择一份标准试卷";
        return null;
      }
      if (composer.selectedBankIds.length === 0) return "请至少勾选一个来源题库";
      if (composer.previewItems.length === 0) return "请先生成并确认选题预览";
      return null;
    }
    if (step === 2) {
      if (classIds.length === 0) return "请至少选择一个参与班级";
      return null;
    }
    return null;
  }

  function handleNextStep() {
    const err = validateStep(currentStep);
    if (err) {
      setStepErrors((prev) => ({ ...prev, [currentStep]: err }));
      toast({ type: "warning", title: err });
      return;
    }
    setStepErrors((prev) => ({ ...prev, [currentStep]: undefined }));
    if (currentStep < 3) {
      setCurrentStep((s) => (s + 1) as StepIndex);
      if (!isDesktop) {
        mobileScrollRef.current?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }
    }
  }

  function handlePrevStep() {
    if (currentStep > 0) {
      setStepErrors((prev) => ({ ...prev, [currentStep]: undefined }));
      setCurrentStep((s) => (s - 1) as StepIndex);
      if (!isDesktop) {
        mobileScrollRef.current?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }
    }
  }

  function handleStepSelect(index: number) {
    if (index === 0 || index === 1 || index === 2 || index === 3) {
      setStepErrors((prev) => ({ ...prev, [index]: undefined }));
      setCurrentStep(index);
      if (!isDesktop) {
        mobileScrollRef.current?.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }
    }
  }

  async function handleRunTrackBPreview() {
    setStepErrors((prev) => ({ ...prev, 1: undefined }));
    await composer.runPreview({
      onNoBanks: () => {
        setStepErrors((prev) => ({ ...prev, 1: "请至少勾选一个来源题库" }));
      },
      onNoRules: () => {
        setStepErrors((prev) => ({ ...prev, 1: "请设置至少一条有效抽题数量" }));
      },
      onEmpty: () => {
        setStepErrors((prev) => ({ ...prev, 1: "当前条件下未能抽出题目，请调整规则" }));
      },
      onError: (msg) => {
        setStepErrors((prev) => ({ ...prev, 1: msg }));
      },
      onSuccess: () => {
        setStepErrors((prev) => ({ ...prev, 1: undefined }));
        setTrackBTab("preview");
      },
    });
  }

  async function handleSubmit() {
    for (const s of [0, 1, 2] as const) {
      const err = validateStep(s);
      if (err) {
        setStepErrors((prev) => ({ ...prev, [s]: err }));
        setFormError(err);
        setCurrentStep(s);
        toast({ type: "warning", title: err });
        return;
      }
    }

    setSubmitBusy(true);
    setFormError(null);
    try {
      const deadline = combineDeadlineToIso(deadlineDate, deadlineTime);
      const payload: Record<string, unknown> = {
        name: name.trim(),
        type,
        sourceType,
        subjectId,
        subjectName: subjectName.trim() || null,
        allowRepeat,
        repeatLimit: allowRepeat && repeatLimit !== null && repeatLimit >= 1 ? repeatLimit : null,
        deadline,
        timeLimitSec:
          type === "EXAM" && enableTimeLimit && timeLimitMin >= 1
            ? Math.round(timeLimitMin) * 60
            : null,
        shuffleQuestions,
        shuffleOptions,
        classIds,
        defaultScore:
          sourceType === "BANKS" && composer.mode === "WHOLE" ? composer.wholeScore : 2,
      };

      if (sourceType === "PAPER") {
        payload.paperId = selectedPaperId;
      } else {
        payload.bankIds = composer.selectedBankIds;
        payload.selection = composer.previewItems.map((it) => ({
          questionId: it.questionId,
          score: it.score,
        }));
        payload.blueprint = composer.blueprint;
        if (saveAsPaper) {
          payload.saveAsPaper = {
            enabled: true,
            paperName: savePaperName.trim() || `${name.trim()} · 标准试卷`,
          };
        }
      }

      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "创建考试失败，请重试");
      }

      const createdId = json.data.id;
      toast({
        type: "success",
        title: "考试已创建并发布",
        description: `已下发至 ${classIds.length} 个班级（共 ${selectedStudentTotal} 名学生）。`,
        action: {
          label: "查看成绩统计",
          onClick: () => router.push(teacherRoutes.examStats(createdId)),
        },
      });
      router.push(teacherRoutes.exams());
    } catch (err) {
      const msg = err instanceof Error ? err.message : "创建考试失败，请重试";
      setFormError(msg);
      toast({ type: "error", title: msg });
      setSubmitBusy(false);
    }
  }

  const allFourSteps: StepperStep[] = [
    {
      id: "info",
      label: "基本信息",
      description: name.trim()
        ? `${name.trim()} · ${type === "EXAM" ? "正式考试" : "日常练习"}`
        : "填写名称、科目与作答规则",
      error: stepErrors[0],
    },
    {
      id: "source",
      label: "试卷来源",
      description:
        sourceType === "PAPER"
          ? selectedPaper
            ? `${selectedPaper.name} · ${selectedPaper.questionCount} 题`
            : "选择已有标准试卷"
          : composer.previewItems.length > 0
            ? `跨库已抽 ${composer.previewItems.length} 题 · ${composer.totalScore} 分`
            : "跨题库抽题并预览",
      error: stepErrors[1],
    },
    {
      id: "classes",
      label: "参与班级",
      description:
        classIds.length > 0
          ? `已选 ${classIds.length} 班 · ${selectedStudentTotal} 人`
          : "勾选参与考试的授课班级",
      error: stepErrors[2],
    },
    {
      id: "confirm",
      label: "确认发布",
      description: "核对配置并生成不可变快照",
      error: stepErrors[3],
    },
  ];

  const step0Content = (
    <div className={styles.stepStageStack} aria-label="基本信息与作答规则">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>填写考试基本信息</h2>
      </div>

      {initialPaper && sourceType === "PAPER" && selectedPaperId === initialPaper.id && (
        <div className={styles.linkedPaperStrip}>
          <div className={styles.linkedPaperInfo}>
            {initialPaper.subjectColor && (
              <span
                className={styles.dot6}
                style={{ backgroundColor: initialPaper.subjectColor }}
                aria-hidden="true"
              />
            )}
            <span className={styles.linkedPaperText}>
              已关联标准试卷「{initialPaper.name}」（{initialPaper.questionCount} 题 · 总分{" "}
              {initialPaper.totalScore} 分）
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCurrentStep(1)}
          >
            更换试卷
          </Button>
        </div>
      )}

      <div className={styles.formGrid}>
        <div className={styles.fullSpan}>
          <Input
            label="考试 / 练习名称"
            value={name}
            onChange={(e) => {
              const val = e.target.value;
              setName(val);
              if (val.trim()) setStepErrors((prev) => ({ ...prev, 0: undefined }));
            }}
            placeholder="例：第 3 章综合随堂练习 / 期中模拟测试"
            maxLength={100}
            required
            disabled={submitBusy}
          />
        </div>

        <div className={`${styles.fieldBlock} ${styles.segmentedWrap}`}>
          <FieldLabelWithTooltip
            label="任务类型"
            tip="日常练习默认允许重复作答；正式考试默认限作答 1 次且可设置单次作答倒计时。"
          />
          <SegmentedControl
            label="任务类型"
            fullWidth
            value={type}
            onValueChange={(val) => {
              const next = val as "PRACTICE" | "EXAM";
              setType(next);
              setAllowRepeat(next === "PRACTICE");
            }}
            options={[
              { value: "PRACTICE", label: "日常练习" },
              { value: "EXAM", label: "正式考试" },
            ]}
          />
        </div>

        <SubjectComboboxField
          label="所属科目"
          tip="输入关键词选择系部科目，或直接输入新名称自动创建归类。"
          subjects={subjects}
          subjectId={subjectId}
          subjectName={subjectName}
          onChange={(next) => {
            setSubjectId(next.subjectId);
            setSubjectName(next.subjectName);
          }}
          disabled={submitBusy}
        />

        <div className={`${styles.fieldBlock} ${styles.fullSpan}`}>
          <div className={styles.deadlineRow}>
            <div className={styles.deadlineInputsRow}>
              <div className={styles.deadlineInputSlot}>
                <DatePicker
                  label="截止时间（可选，留空表示不限截止）"
                  value={deadlineDate}
                  onChange={(next) => {
                    setDeadlineDate(next);
                    if (next && !deadlineTime) setDeadlineTime("23:59");
                  }}
                  minDate={todayBase}
                  locale="zh-CN"
                  format={{ year: "numeric", month: "long", day: "numeric" }}
                  placeholder="选择截止日期（留空不限）"
                  showToday
                  disabled={submitBusy}
                />
              </div>

              {deadlineDate && (
                <div className={styles.deadlineTimeSlot}>
                  <TimePicker
                    label="截止时刻"
                    value={deadlineTime}
                    onChange={setDeadlineTime}
                    format="24h"
                    minuteStep={15}
                    placeholder="选择时刻"
                    disabled={submitBusy}
                  />
                </div>
              )}
            </div>

            <div className={styles.presetGroup} aria-label="快捷截止时间">
              {[
                { label: "今天 23:59", days: 0 },
                { label: "明天 23:59", days: 1 },
                { label: "3 天后", days: 3 },
                { label: "一周后", days: 7 },
              ].map((preset) => {
                const isActive = Boolean(
                  deadlineDate &&
                    todayBase &&
                    isSameCalendarDay(
                      deadlineDate,
                      new Date(
                        todayBase.getFullYear(),
                        todayBase.getMonth(),
                        todayBase.getDate() + preset.days,
                      ),
                    ) &&
                    deadlineTime === "23:59",
                );
                return (
                  <button
                    key={preset.label}
                    type="button"
                    className={styles.presetChipBtn}
                    data-active={isActive ? "true" : undefined}
                    disabled={submitBusy}
                    onClick={() => {
                      setDeadlineDate(buildPresetDeadlineDate(preset.days));
                      setDeadlineTime("23:59");
                    }}
                  >
                    <CalendarClock size={14} strokeWidth={1.75} aria-hidden={true} />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                className={styles.presetChipBtn}
                data-active={!deadlineDate ? "true" : undefined}
                disabled={submitBusy}
                onClick={() => {
                  setDeadlineDate(undefined);
                  setDeadlineTime("23:59");
                }}
              >
                <span>不限时</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.rulesCard} aria-label="作答规则设置">
        {type === "EXAM" && (
          <div className={styles.ruleRow}>
            <div className={styles.ruleRowMain}>
              <span className={styles.ruleLabel}>限制单次作答时长</span>
              {enableTimeLimit && (
                <div className={`${styles.inlineNumberSlot} ${styles.numberFull}`}>
                  <NumberField
                    label="单次作答时长"
                    size="sm"
                    value={timeLimitMin}
                    onValueChange={setTimeLimitMin}
                    min={1}
                    max={600}
                    step={5}
                    suffix=" 分钟"
                    limitHint={false}
                    disabled={submitBusy}
                  />
                </div>
              )}
            </div>
            <Switch
              aria-label="限制单次作答时长"
              checked={enableTimeLimit}
              onCheckedChange={setEnableTimeLimit}
              disabled={submitBusy}
            />
          </div>
        )}

        <div className={styles.ruleRow}>
          <div className={styles.ruleRowMain}>
            <div className={styles.ruleLabelGroup}>
              <span className={styles.ruleLabel}>允许学生重复作答</span>
              {allowRepeat && (
                <div className={styles.repeatSubControl}>
                  <div className={styles.presetGroup} aria-label="最多作答次数快捷设置">
                    {[2, 3, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={styles.presetChipBtn}
                        data-active={repeatLimit === count ? "true" : undefined}
                        disabled={submitBusy}
                        onClick={() => setRepeatLimit(count)}
                      >
                        {count}次
                      </button>
                    ))}
                    <button
                      type="button"
                      className={styles.presetChipBtn}
                      data-active={repeatLimit === null ? "true" : undefined}
                      disabled={submitBusy}
                      onClick={() => setRepeatLimit(null)}
                    >
                      不限制
                    </button>
                    {repeatLimit === null && (
                      <button
                        type="button"
                        className={styles.presetChipBtn}
                        disabled={submitBusy}
                        onClick={() => setRepeatLimit(2)}
                      >
                        自定义
                      </button>
                    )}
                  </div>

                  {repeatLimit !== null && (
                    <div className={`${styles.inlineNumberAligned} ${styles.numberFull}`}>
                      <NumberField
                        label="最多作答次数"
                        size="sm"
                        value={repeatLimit}
                        onValueChange={setRepeatLimit}
                        min={1}
                        max={99}
                        step={1}
                        suffix=" 次"
                        limitHint={false}
                        disabled={submitBusy}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          <Switch
            aria-label="允许学生重复作答"
            checked={allowRepeat}
            onCheckedChange={setAllowRepeat}
            disabled={submitBusy}
          />
        </div>

        <div className={styles.ruleRow}>
          <FieldLabelWithTooltip
            label="随机题序"
            tip="每位学生进入考试时，题目顺序自动随机打乱。"
          />
          <Switch
            aria-label="随机题序"
            checked={shuffleQuestions}
            onCheckedChange={setShuffleQuestions}
            disabled={submitBusy}
          />
        </div>

        <div className={styles.ruleRow}>
          <FieldLabelWithTooltip
            label="随机选项"
            tip="选择题选项展示顺序随机排列，系统判分自动映射原答案。"
          />
          <Switch
            aria-label="随机选项"
            checked={shuffleOptions}
            onCheckedChange={setShuffleOptions}
            disabled={submitBusy}
          />
        </div>
      </div>
    </div>
  );

  const step1Content = (
    <div className={styles.stepStageStack} aria-label="试卷来源">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>选择试卷来源</h2>
      </div>

      <RadioCards
        aria-label="试卷来源轨道"
        layout="grid"
        minColumnWidth={240}
        value={sourceType}
        onValueChange={(val) => {
          setSourceType(val as "PAPER" | "BANKS");
          setStepErrors((prev) => ({ ...prev, 1: undefined }));
        }}
        options={[
          {
            value: "PAPER",
            label: "从已有标准试卷发布",
            description: "复用自建或收藏的标准试卷，核对卷面后一键派发给班级",
            icon: <FileSpreadsheet size={18} strokeWidth={1.75} aria-hidden={true} />,
          },
          {
            value: "BANKS",
            label: "从题库直接跨库组卷",
            description: "多选题库去重抽题并预览换题，默认不写入标准试卷库",
            icon: <BookOpen size={18} strokeWidth={1.75} aria-hidden={true} />,
          },
        ]}
      />

      {sourceType === "PAPER" ? (
        <div className={styles.trackPanel}>
          <div className={styles.paperFilterBar}>
            <div className={`${styles.paperSubjectSelect} arcSrLabelField`}>
              <Select
                label="按科目筛选试卷"
                value={paperSubjectFilter}
                onValueChange={setPaperSubjectFilter}
                options={[
                  { value: "__ALL__", label: "全部科目" },
                  ...paperFilterMeta.subjects.map((s) => ({
                    value: String(s.id),
                    label: s.name,
                  })),
                  ...(paperFilterMeta.hasUncategorized || paperSubjectFilter === "__NONE__"
                    ? [{ value: "__NONE__", label: "未归类" }]
                    : []),
                ]}
              />
            </div>
            <div className={`${styles.paperSearchWrap} arcSrLabelField`}>
              <SearchField
                label="搜索标准试卷"
                placeholder="筛选试卷名称、科目或创建人"
                value={paperSearch}
                onValueChange={setPaperSearch}
              />
            </div>
          </div>

          {filteredPapers.length === 0 ? (
            <EmptyState
              icon={<FileSpreadsheet size={20} strokeWidth={1.75} aria-hidden={true} />}
              title={papers.length === 0 ? "暂无可选标准试卷" : "没有匹配的标准试卷"}
              description={
                papers.length === 0
                  ? "可直接切换「从题库直接跨库组卷」，或先在试卷库新建标准试卷。"
                  : "尝试清除搜索词或切换科目筛选条件。"
              }
              action={
                <div className={styles.emptyActions}>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setSourceType("BANKS")}
                  >
                    切换跨库组卷
                  </Button>
                  {papers.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setPaperSearch("");
                        setPaperSubjectFilter("__ALL__");
                      }}
                    >
                      重置筛选
                    </Button>
                  )}
                </div>
              }
            />
          ) : (
            <div className={styles.paperListBox}>
              <ScrollArea className={styles.paperScrollArea} fade={14} label="可选标准试卷列表">
                <div role="radiogroup" aria-label="选择标准试卷">
                  {filteredPapers.map((p) => {
                    const selected = selectedPaperId === p.id;
                    return (
                      <div
                        key={p.id}
                        role="radio"
                        tabIndex={0}
                        aria-checked={selected}
                        data-selected={selected ? "true" : undefined}
                        className={styles.paperRow}
                        onClick={() => selectPaper(p)}
                        onKeyDown={(e) => {
                          if (e.key === " " || e.key === "Enter") {
                            e.preventDefault();
                            selectPaper(p);
                          }
                        }}
                      >
                        <span className={styles.paperRadioDot} aria-hidden="true">
                          {selected && <span className={styles.paperRadioInner} />}
                        </span>

                        <div className={styles.paperRowInfo}>
                          <span className={styles.paperRowName}>{p.name}</span>
                          <div className={styles.paperRowMeta}>
                            {p.subject ? (
                              <span className={styles.subjectChip}>
                                <span
                                  className={styles.dot6}
                                  style={{ backgroundColor: p.subjectColor ?? "var(--accent)" }}
                                  aria-hidden="true"
                                />
                                <span>{p.subject}</span>
                              </span>
                            ) : (
                              <span>未归类</span>
                            )}
                            <span>·</span>
                            <span>{p.questionCount} 题</span>
                            <span>·</span>
                            <span>总分 {p.totalScore} 分</span>
                            <span>·</span>
                            <span>{p.ownerName}</span>
                            {p.origin === "saved" && (
                              <>
                                <span>·</span>
                                <span>已收藏</span>
                              </>
                            )}
                            {p.origin === "shared" && (
                              <>
                                <span>·</span>
                                <span>系部共享</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div
                          className={styles.paperRowAction}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setPreviewPaper(p);
                              setPreviewOverlayOpen(true);
                            }}
                          >
                            <Eye size={14} strokeWidth={1.75} aria-hidden={true} />
                            <span>预览</span>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.trackPanel}>
          <div className={styles.segmentedWrap}>
            <SegmentedControl
              label="跨库组卷视图"
              fullWidth
              value={trackBTab}
              onValueChange={(v) => setTrackBTab(v as "config" | "preview")}
              options={[
                { value: "config", label: "选库与规则" },
                {
                  value: "preview",
                  label: "选题预览",
                  accessory: composer.previewItems.length,
                },
              ]}
            />
          </div>

          {trackBTab === "config" ? (
            <div className={styles.trackBConfigStack}>
              <BankPickerPanel
                composer={composer}
                subjects={subjects}
                compact
                onAfterSelect={() => setStepErrors((prev) => ({ ...prev, 1: undefined }))}
              />

              <div className={styles.sectionDivider} />

              <ComposeRulesPanel composer={composer} />

              <div className={styles.trackBPreviewBar}>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={composer.previewBusy}
                  disabled={composer.previewBusy || composer.selectedBankIds.length === 0}
                  onClick={() => void handleRunTrackBPreview()}
                >
                  <Sparkles size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>
                    {composer.previewItems.length > 0 ? "重新生成选题预览" : "生成选题预览"}
                  </span>
                </Button>
              </div>
            </div>
          ) : (
            <ComposePreviewPanel
              composer={composer}
              onRerunPreview={() => void handleRunTrackBPreview()}
              onEmptyAction={() => setTrackBTab("config")}
              emptyActionLabel="返回选库与规则"
            />
          )}

          <div className={styles.savePaperBox}>
            <div className={styles.savePaperToggleRow}>
              <FieldLabelWithTooltip
                label="同时将本次组卷保存为标准试卷"
                tip="开启后会在试卷库中沉淀一份可复用的标准试卷；不开启则仅本次考试生成快照。"
              />
              <Switch
                aria-label="同时将本次组卷保存为标准试卷"
                checked={saveAsPaper}
                onCheckedChange={setSaveAsPaper}
                disabled={submitBusy}
              />
            </div>

            {saveAsPaper && (
              <div className={styles.savePaperFields}>
                <Input
                  label="标准试卷名称"
                  value={savePaperName}
                  onChange={(e) => setSavePaperName(e.target.value)}
                  placeholder={`${name.trim() || "本次考试"} · 标准试卷`}
                  maxLength={100}
                  disabled={submitBusy}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  const allClassesSelected = classes.length > 0 && classIds.length === classes.length;

  const step2Content = (
    <div className={styles.stepStageStack} aria-label="参与班级">
      <div className={styles.stepHeader}>
        <div className={styles.classStatsCluster}>
          <AnimatedCounter label="已选班级" value={classIds.length} suffix=" 个" />
          <AnimatedCounter label="覆盖学生" value={selectedStudentTotal} suffix=" 人" />
        </div>

        {classes.length > 0 && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              if (allClassesSelected) {
                setClassIds([]);
              } else {
                setClassIds(classes.map((c) => c.id));
                setStepErrors((prev) => ({ ...prev, 2: undefined }));
              }
            }}
          >
            {allClassesSelected ? "取消全选" : "全选授课班级"}
          </Button>
        )}
      </div>

      {classes.length === 0 ? (
        <EmptyState
          icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="暂无授课班级"
          description="请先在班级管理中创建或加入授课班级后再发布考试。"
          action={
            <Button type="button" variant="secondary" onClick={() => router.push(teacherRoutes.classes())}>
              前往班级管理
            </Button>
          }
        />
      ) : (
        <>
          {classes.length > 6 && (
            <div className="arcSrLabelField">
              <SearchField
                label="搜索授课班级"
                placeholder="筛选班级名称"
                value={classSearch}
                onValueChange={setClassSearch}
              />
            </div>
          )}

          {filteredClasses.length === 0 ? (
            <EmptyState
              icon={<Users size={20} strokeWidth={1.75} aria-hidden={true} />}
              title="没有匹配的班级"
              description="尝试调整关键词或清空搜索条件。"
              action={
                <Button type="button" variant="ghost" size="sm" onClick={() => setClassSearch("")}>
                  清除搜索
                </Button>
              }
            />
          ) : (
            <div className={styles.classGrid}>
              {filteredClasses.map((c) => {
                const checked = classIds.includes(c.id);
                return (
                  <div
                    key={c.id}
                    className={styles.classCard}
                    data-checked={checked ? "true" : undefined}
                    onClick={() => toggleClass(c.id)}
                  >
                    <div className={styles.classCheckSlot} onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleClass(c.id)}
                        aria-label={`选择班级 ${c.name}`}
                      />
                    </div>
                    <span className={styles.className}>{c.name}</span>
                    <span className={styles.classCount}>{c.studentCount} 人</span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );

  const step3Content = (
    <div className={styles.stepStageStack} aria-label="确认发布">
      <div className={styles.stepHeader}>
        <h2 className={styles.stepTitle}>确认配置并发布</h2>
      </div>

      <div className={styles.summaryCard}>
        <div className={styles.summarySection}>
          <div className={styles.summarySectionHead}>
            <span className={styles.summarySectionTitle}>基本信息与规则</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCurrentStep(0)}>
              修改
            </Button>
          </div>
          <dl className={styles.summaryDl}>
            <div className={styles.summaryItem}>
              <dt>任务名称</dt>
              <dd>{name.trim() || "未填写"}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>类型与科目</dt>
              <dd>
                {type === "EXAM" ? "正式考试" : "日常练习"} · {subjectName.trim() || "未归类"}
              </dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>截止时间</dt>
              <dd>{formatDeadlineDisplay(deadlineDate, deadlineTime)}</dd>
            </div>
            <div className={styles.summaryItem}>
              <dt>作答策略</dt>
              <dd>
                {allowRepeat
                  ? repeatLimit !== null
                    ? `允许重做（最多 ${repeatLimit} 次）`
                    : "允许重做（不限次数）"
                  : "限作答 1 次"}
                {type === "EXAM"
                  ? enableTimeLimit
                    ? ` · 限时 ${timeLimitMin} 分钟`
                    : " · 不限时"
                  : ""}
                {shuffleQuestions ? " · 随机题序" : ""}
                {shuffleOptions ? " · 随机选项" : ""}
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.summarySection}>
          <div className={styles.summarySectionHead}>
            <span className={styles.summarySectionTitle}>试卷来源</span>
            <div className={styles.summaryHeadActions}>
              {sourceType === "PAPER" && selectedPaper && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPreviewPaper(selectedPaper);
                    setPreviewOverlayOpen(true);
                  }}
                >
                  预览题目
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={() => setCurrentStep(1)}>
                修改
              </Button>
            </div>
          </div>
          <dl className={styles.summaryDl}>
            <div className={`${styles.summaryItem} ${styles.summarySpanFull}`}>
              <dt>来源方式</dt>
              <dd>
                {sourceType === "PAPER" && selectedPaper
                  ? `标准试卷「${selectedPaper.name}」（${selectedPaper.questionCount} 题 · 总分 ${selectedPaper.totalScore} 分）`
                  : `跨库组卷（${composer.selectedBankIds.length} 个题库 · ${composer.previewItems.length} 题 · 总分 ${composer.totalScore} 分）`}
              </dd>
            </div>
            {sourceType === "BANKS" && composer.typeCountsInPreview.length > 0 && (
              <div className={`${styles.summaryItem} ${styles.summarySpanFull}`}>
                <dt>题型构成</dt>
                <dd>
                  {composer.typeCountsInPreview
                    .map((item) => `${QUESTION_TYPE_LABELS[item.type]} ${item.count} 题`)
                    .join(" · ")}
                  {saveAsPaper ? " · 同步保存为私有标准试卷（可在试卷库调整共享）" : ""}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className={styles.summarySection}>
          <div className={styles.summarySectionHead}>
            <span className={styles.summarySectionTitle}>参与班级</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCurrentStep(2)}>
              修改
            </Button>
          </div>
          <dl className={styles.summaryDl}>
            <div className={`${styles.summaryItem} ${styles.summarySpanFull}`}>
              <dt>下发范围（共 {selectedStudentTotal} 名学生）</dt>
              <dd>
                {selectedClasses.length > 0
                  ? selectedClasses.map((c) => `${c.name}（${c.studentCount}人）`).join("、")
                  : "未选择班级"}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <Alert tone="info" title="不可变试卷快照">
        提交发布后将立即生成独立试卷快照，后续修改原题库或标准试卷均不会影响本次考试题目与判分。
      </Alert>
    </div>
  );

  const stepPanels = [step0Content, step1Content, step2Content, step3Content] as const;

  const headerStatusText =
    sourceType === "PAPER" && selectedPaper
      ? `${selectedPaper.questionCount} 题 · ${selectedPaper.totalScore} 分 · 已选 ${classIds.length} 班`
      : sourceType === "BANKS" && composer.previewItems.length > 0
        ? `已抽 ${composer.previewItems.length} 题 · ${composer.totalScore} 分 · 已选 ${classIds.length} 班`
        : `步骤 ${currentStep + 1} / 4`;

  const mobileRailItems: FloatingButtonGroupItem[] = [
    {
      id: "nav",
      label: mobileNavOpen ? "关闭功能切换" : "切换功能区",
      icon: (
        <IconMorph
          name="menu"
          state={mobileNavOpen}
          size={20}
          strokeWidth={1.75}
          aria-hidden={true}
        />
      ),
      pressed: mobileNavOpen,
      onSelect: () => {
        wakeRail();
        setMobileStepsOpen(false);
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "steps",
      label: "步骤总览",
      icon: <ListChecks size={20} strokeWidth={1.75} aria-hidden={true} />,
      pressed: mobileStepsOpen,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setMobileStepsOpen(true);
      },
    },
  ];

  const hasStepError = Object.values(stepErrors).some(Boolean);

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="exams"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
    >
      <div className={styles.workspace}>
        {isDesktop ? (
          <div className={styles.stageShell}>
            <div className={styles.desktopCrumbBar}>
              <Breadcrumb
                ariaLabel="考试导航"
                items={[
                  { label: "考试管理", href: teacherRoutes.exams() },
                  { label: "新建考试" },
                ]}
              />
            </div>

            <section className={styles.stageCard} aria-label="新建考试向导">
              <header className={styles.stageHeader}>
                <h1 className={styles.stageTitle}>新建考试 / 练习</h1>
                <span className={styles.stageHeaderMeta}>{headerStatusText}</span>
              </header>

              <div className={styles.stageBody}>
                <aside className={styles.stageStepperCol} aria-label="发布步骤">
                  <Stepper
                    orientation="vertical"
                    details="all"
                    current={currentStep}
                    onStepSelect={handleStepSelect}
                    steps={allFourSteps}
                    label="新建考试步骤"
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
                      <m.div
                        key={`desktop-exam-step-${currentStep}`}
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
                      </m.div>
                    </AnimatePresence>
                  </div>

                  <footer className={styles.stageFooter}>
                    {currentStep > 0 && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={submitBusy || composer.previewBusy}
                        onClick={handlePrevStep}
                      >
                        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
                        <span>上一步</span>
                      </Button>
                    )}

                    <div className={styles.stageFooterActions}>
                      {currentStep < 3 ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          disabled={submitBusy}
                          onClick={handleNextStep}
                        >
                          <span>下一步</span>
                          <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="primary"
                          size="md"
                          loading={submitBusy}
                          disabled={submitBusy}
                          onClick={() => void handleSubmit()}
                        >
                          <Send size={16} strokeWidth={1.75} aria-hidden={true} />
                          <span>确认创建并发布</span>
                        </Button>
                      )}
                    </div>
                  </footer>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <>
            <header className={styles.mobilePageHeader}>
              <div className={styles.mobileHeaderBar}>
                <div className={styles.mobileHeaderLeft}>
                  <Link
                    href={teacherRoutes.exams()}
                    prefetch={false}
                    className={styles.mobileBackLink}
                    aria-label="返回考试管理"
                  >
                    <ArrowLeft size={18} strokeWidth={1.75} aria-hidden={true} />
                  </Link>
                  <h1 className={styles.mobileTitle}>新建考试 / 练习</h1>
                </div>
                <MobileUserMenuButton />
              </div>
            </header>

            <ScrollArea
              className={styles.mobileScrollArea}
              viewportClassName={styles.mobileScrollViewport}
              viewportRef={mobileScrollRef}
              fade={16}
              label="新建考试工作区"
              onScroll={handleMobileScroll}
            >
              {formError && (
                <div className={styles.mobileAlertBox}>
                  <Alert tone="danger" title="请检查配置" onDismiss={() => setFormError(null)}>
                    {formError}
                  </Alert>
                </div>
              )}

              <div className={styles.mobileStepperBox}>
                <Stepper
                  orientation="horizontal"
                  details="current"
                  current={currentStep}
                  onStepSelect={handleStepSelect}
                  steps={allFourSteps}
                  label="新建考试步骤"
                />
              </div>

              <div className={styles.mobileStepCard}>
                {stepPanels[currentStep]}

                <div className={styles.mobileStepFooter}>
                  {currentStep > 0 && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={submitBusy || composer.previewBusy}
                      onClick={handlePrevStep}
                    >
                      <ArrowLeft size={16} strokeWidth={1.75} aria-hidden={true} />
                      <span>上一步</span>
                    </Button>
                  )}

                  <div className={styles.mobileStepFooterNext}>
                    {currentStep < 3 ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        disabled={submitBusy}
                        onClick={handleNextStep}
                      >
                        <span>下一步</span>
                        <ArrowRight size={16} strokeWidth={1.75} aria-hidden={true} />
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        loading={submitBusy}
                        disabled={submitBusy}
                        onClick={() => void handleSubmit()}
                      >
                        <Send size={16} strokeWidth={1.75} aria-hidden={true} />
                        <span>确认创建并发布</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </ScrollArea>
          </>
        )}
      </div>

      {/* 移动端右下角悬浮操作轨 */}
      {!isDesktop && (
        <div
          className={styles.floatingRail}
          onPointerEnter={() => setRailHovering(true)}
          onPointerLeave={() => setRailHovering(false)}
          onFocus={() => setRailActivityTick((t) => t + 1)}
        >
          <AnimatePresence>
            {showBackToTop && !mobileNavOpen && !mobileStepsOpen && (
              <m.button
                key="new-exam-back-to-top"
                type="button"
                className={`${styles.floatingRailLayer} ${styles.circleFab}`}
                aria-label="回到顶部"
                onClick={scrollToTop}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.78, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={
                  reduced
                    ? { opacity: 0, transition: { duration: 0 } }
                    : {
                        opacity: 0,
                        scale: 0.78,
                        y: 10,
                        transition: {
                          duration: motionTokens.duration.exit,
                          ease: [...motionTokens.ease.exit],
                        },
                      }
                }
                transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
              >
                <ArrowUp size={20} strokeWidth={1.75} aria-hidden={true} />
              </m.button>
            )}
          </AnimatePresence>

          <AnimatePresence mode="popLayout" initial={false}>
            {railCollapsed && !mobileNavOpen ? (
              <m.button
                key="new-exam-rail-collapsed"
                type="button"
                className={`${styles.floatingRailLayer} ${styles.circleFab}`}
                aria-label="展开快捷操作栏"
                onClick={wakeRail}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.82 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={
                  reduced
                    ? { opacity: 0, transition: { duration: 0 } }
                    : {
                        opacity: 0,
                        scale: 0.82,
                        transition: {
                          duration: motionTokens.duration.instant,
                          ease: [...motionTokens.ease.exit],
                        },
                      }
                }
                transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
              >
                <IconMorph name="menu" state={false} size={20} strokeWidth={1.75} />
                {hasStepError && <span className={styles.collapsedDot} aria-hidden="true" />}
              </m.button>
            ) : (
              <m.div
                key="new-exam-rail-expanded"
                className={styles.floatingRailLayer}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={
                  reduced
                    ? { opacity: 0, transition: { duration: 0 } }
                    : {
                        opacity: 0,
                        scale: 0.88,
                        y: 12,
                        transition: {
                          duration: motionTokens.duration.exit,
                          ease: [...motionTokens.ease.exit],
                        },
                      }
                }
                transition={reduced ? { duration: 0 } : motionTokens.spring.morph}
              >
                <FloatingButtonGroup
                  label="新建考试快捷操作栏"
                  variant="floating"
                  size="md"
                  orientation="vertical"
                  iconOnly
                  tooltipSide="left"
                  className={styles.mobileFloatingTray}
                  items={mobileRailItems}
                />
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* 移动端步骤总览 BottomSheet */}
      <BottomSheet
        open={mobileStepsOpen}
        onOpenChange={setMobileStepsOpen}
        title="发布步骤总览"
        description={headerStatusText}
        detents={[0.56, 0.84]}
        closeLabel="关闭"
      >
        <div className={styles.sheetStepsList}>
          {allFourSteps.map((s, idx) => {
            const isCurrent = idx === currentStep;
            const isComplete = idx < currentStep && !s.error;
            const canJump = idx <= currentStep;
            return (
              <button
                key={s.id}
                type="button"
                className={styles.sheetStepRow}
                data-current={isCurrent ? "true" : undefined}
                data-error={s.error ? "true" : undefined}
                disabled={!canJump}
                onClick={() => {
                  handleStepSelect(idx);
                  setMobileStepsOpen(false);
                }}
              >
                <span className={styles.sheetStepIndex} data-complete={isComplete ? "true" : undefined}>
                  {isComplete ? <Check size={14} strokeWidth={1.75} aria-hidden={true} /> : idx + 1}
                </span>
                <div className={styles.sheetStepInfo}>
                  <span className={styles.sheetStepTitle}>{s.label}</span>
                  <span className={styles.sheetStepDesc}>{s.error || s.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* 标准试卷题目预览抽屉 / 底部抽屉 */}
      {previewOverlayMounted && (
        <PaperPreviewOverlay
          paper={previewPaper}
          open={previewOverlayOpen}
          onOpenChange={setPreviewOverlayOpen}
          isDesktop={isDesktop}
          selectedPaperId={selectedPaperId}
          onSelectPaper={(paper) => {
            setSourceType("PAPER");
            selectPaper(paper);
          }}
        />
      )}
    </TeacherShell>
  );
}
