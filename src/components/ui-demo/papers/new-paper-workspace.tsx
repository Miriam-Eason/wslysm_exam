"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Save, Sparkles } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Alert } from "@/components/arc/alert/alert";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Stepper, type StepperStep } from "@/components/arc/stepper/stepper";
import { Textarea } from "@/components/arc/textarea/textarea";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { ArcDemoShell, MobileUserMenuButton } from "@/components/ui-demo/banks/arc-demo-shell";
import type { SubjectOption } from "@/components/ui-demo/banks/types";
import { demoRoutes } from "@/components/ui-demo/routes";
import {
  BankPickerPanel,
  ComposePreviewPanel,
  ComposeRulesPanel,
} from "@/components/ui-demo/shared/cross-bank-panels";
import {
  FieldLabelWithTooltip,
  SubjectComboboxField,
} from "@/components/ui-demo/shared/subject-combobox-field";
import type { ComposerBankOption } from "@/components/ui-demo/shared/types";
import { useCrossBankComposer } from "@/components/ui-demo/shared/use-cross-bank-composer";
import { useMediaMatch } from "@/components/ui-demo/use-media-match";
import styles from "./new-paper-workspace.module.css";

export type { ComposerBankOption } from "@/components/ui-demo/shared/types";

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

  const [currentStep, setCurrentStep] = useState<0 | 1 | 2 | 3>(0);
  const [stepErrors, setStepErrors] = useState<Record<number, string | undefined>>({});

  // 1. 基本信息
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [visibility, setVisibility] = useState<"DEPARTMENT" | "PRIVATE">("DEPARTMENT");

  // 2. 跨库组卷共享状态与方法
  const composer = useCrossBankComposer({
    banks,
    initialMode: "QUICK",
    initialWholeScore: 2,
  });

  const [saveBusy, setSaveBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"config" | "preview">("config");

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
      if (composer.selectedBankIds.length === 0) {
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

  async function runPreview() {
    setFormError(null);
    setStepErrors((prev) => ({ ...prev, 2: undefined }));
    await composer.runPreview({
      onNoBanks: () => {
        setStepErrors((prev) => ({ ...prev, 1: "请至少勾选一个来源题库" }));
        setCurrentStep(1);
      },
      onNoRules: () => {
        setStepErrors((prev) => ({ ...prev, 2: "请设置至少一条有效抽题数量" }));
      },
      onEmpty: () => {
        setStepErrors((prev) => ({ ...prev, 2: "当前条件下未能抽出题目，请调整规则" }));
      },
      onError: (msg) => {
        setStepErrors((prev) => ({ ...prev, 2: msg }));
      },
      onSuccess: () => {
        if (isDesktop) {
          setCurrentStep(3);
        } else {
          setMobileTab("preview");
        }
      },
    });
  }

  async function handleSavePaper() {
    if (!name.trim()) {
      setFormError("请输入试卷名称");
      setStepErrors((prev) => ({ ...prev, 0: "请输入试卷名称" }));
      setCurrentStep(0);
      if (!isDesktop) setMobileTab("config");
      toast({ type: "warning", title: "请输入试卷名称" });
      return;
    }
    if (composer.previewItems.length === 0) {
      setFormError("请先从题库抽题预览至少 1 道题目");
      if (composer.selectedBankIds.length === 0) {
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
          questions: composer.previewItems.map((it) => ({
            questionId: it.questionId,
            score: it.score,
          })),
          blueprint: composer.blueprint,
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
        description: `共 ${composer.previewItems.length} 题，总分 ${composer.totalScore} 分。`,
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
        composer.selectedBankIds.length > 0
          ? `已选 ${composer.selectedBankIds.length} 个题库 · 可用 ${composer.dims ? composer.dims.total : "…"} 题`
          : "勾选一个或多个来源题库",
      error: stepErrors[1],
    },
    {
      id: "rules",
      label: "抽题规则",
      description:
        composer.previewItems.length > 0
          ? `${composer.mode === "WHOLE" ? "整库全选" : composer.mode === "QUICK" ? "按题型快捷" : "按单元明细"} · 已抽 ${composer.previewItems.length} 题`
          : "配置抽题模式并生成预览",
      error: stepErrors[2],
    },
    {
      id: "preview",
      label: "预览与保存",
      description:
        composer.previewItems.length > 0
          ? `共 ${composer.previewItems.length} 题 · 总分 ${composer.totalScore} 分`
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
          disabled={saveBusy}
        />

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
    <BankPickerPanel
      composer={composer}
      subjects={subjects}
      onAfterSelect={() => setStepErrors((prev) => ({ ...prev, 1: undefined }))}
    />
  );

  const step2Content = <ComposeRulesPanel composer={composer} />;

  const previewContent = (
    <ComposePreviewPanel
      composer={composer}
      onRerunPreview={() => void runPreview()}
      onEmptyAction={() => {
        setCurrentStep(composer.selectedBankIds.length === 0 ? 1 : 2);
        if (!isDesktop) setMobileTab("config");
      }}
    />
  );

  const stepPanels = [step0Content, step1Content, step2Content, previewContent] as const;
  const mobileStepIndex = Math.min(currentStep, 2) as 0 | 1 | 2;

  const headerStatusText =
    composer.previewItems.length > 0
      ? `已抽 ${composer.previewItems.length} 题 · 总分 ${composer.totalScore} 分`
      : composer.selectedBankIds.length > 0
        ? `已选 ${composer.selectedBankIds.length} 个来源题库`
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
                        disabled={composer.previewBusy || saveBusy}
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
                          {composer.previewItems.length > 0 && (
                            <Button
                              type="button"
                              variant="secondary"
                              size="md"
                              onClick={() => setCurrentStep(3)}
                            >
                              <span>查看当前预览（{composer.previewItems.length} 题）</span>
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            loading={composer.previewBusy}
                            disabled={composer.previewBusy || composer.selectedBankIds.length === 0}
                            onClick={() => void runPreview()}
                          >
                            <Sparkles size={16} strokeWidth={1.75} aria-hidden={true} />
                            <span>
                              {composer.previewItems.length > 0 ? "重新预览并继续" : "生成预览并继续"}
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
                          disabled={saveBusy || composer.previewItems.length === 0}
                          onClick={() => void handleSavePaper()}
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
                      accessory: composer.previewItems.length,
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
                      ? composer.dimsLoading
                        ? "正在统计去重库存…"
                        : `已选 ${composer.selectedBankIds.length} 库${composer.dims ? ` · 可用 ${composer.dims.total} 题` : ""}`
                      : composer.previewItems.length > 0
                        ? `已抽 ${composer.previewItems.length} 题 · ${composer.totalScore} 分`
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
                    loading={composer.previewBusy}
                    disabled={composer.previewBusy || composer.selectedBankIds.length === 0}
                    onClick={() => void runPreview()}
                  >
                    <Sparkles size={16} strokeWidth={1.75} aria-hidden={true} />
                    <span>{composer.previewItems.length > 0 ? "重新抽题" : "生成预览"}</span>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className={styles.mobileBottomSummary}>
                <span className={styles.mobileBottomPrimary}>
                  共 {composer.previewItems.length} 题 · {composer.totalScore} 分
                </span>
                <span className={styles.mobileBottomSub}>
                  {composer.previewItems.length > 0
                    ? "支持拖拽把手调整题序"
                    : "请先返回配置并生成抽题"}
                </span>
              </div>
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={saveBusy}
                disabled={saveBusy || composer.previewItems.length === 0}
                onClick={() => void handleSavePaper()}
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
