"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Copy,
  GripVertical,
  Plus,
  RefreshCw,
  Save,
  Send,
  Share2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  AnimatePresence,
  useDragControls,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { m, Reorder, useLazyMount } from "@/components/motion";
import { ActionSwap } from "@/components/arc/action-swap/action-swap";
import { AvatarGroup } from "@/components/arc/avatar-group/avatar-group";
import { Badge } from "@/components/arc/badge/badge";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Breadcrumb } from "@/components/arc/breadcrumb/breadcrumb";
import { Button } from "@/components/arc/button/button";
import { ButtonGroup } from "@/components/arc/button-group/button-group";
import { Combobox } from "@/components/arc/combobox/combobox";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import {
  FloatingButtonGroup,
  type FloatingButtonGroupItem,
} from "@/components/arc/floating-button-group/floating-button-group";
import { IconMorph } from "@/components/arc/icon-morph/icon-morph";
import { Input } from "@/components/arc/input/input";
import { NumberField } from "@/components/arc/number-field/number-field";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { Textarea } from "@/components/arc/textarea/textarea";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { TeacherShell, MobileUserMenuButton } from "@/components/teacher/shell/teacher-shell";
const ResourceShareDialog = dynamic(
  () =>
    import("@/components/teacher/shared/resource-share-dialog").then(
      (mod) => mod.ResourceShareDialog,
    ),
  { ssr: false },
);
import {
  buildCollaboratorAvatars,
  formatShareSummaryText,
} from "@/components/teacher/shared/share-helpers";
import type { SubjectOption } from "@/components/teacher/banks/types";
import { teacherRoutes } from "@/components/teacher/routes";
import { useMediaMatch } from "@/components/teacher/use-media-match";
import { QUESTION_TYPE_LABELS, QUESTION_TYPES, type QType } from "@/lib/question";
import {
  AppendQuestionContent,
  type BankQuestionCandidate,
} from "./append-question-content";
import type {
  PaperBankOption,
  PaperDetailData,
  PaperDetailQuestionItem,
} from "./types";
import styles from "./paper-detail-workspace.module.css";

const RAIL_IDLE_MS = 5000;
const reorderSettle = { ...motionTokens.spring.smooth, restDelta: 0.2 };

function EditableQuestionRow({
  item,
  index,
  total,
  replacing,
  onKeyboardMove,
  onScoreChange,
  onReplace,
  onRemove,
}: {
  item: PaperDetailQuestionItem;
  index: number;
  total: number;
  replacing: boolean;
  onKeyboardMove: (index: number, delta: -1 | 1) => void;
  onScoreChange: (score: number) => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  const reduced = useReducedMotion() ?? false;
  const [dragging, setDragging] = useState(false);
  const y = useMotionValue(0);

  return (
    <Reorder.Item
      value={item}
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragTransition={reorderSettle}
      style={{ y }}
      animate={{ scale: dragging && !reduced ? 1.01 : 1 }}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => {
        setDragging(false);
        if (reduced) y.jump(0);
      }}
      transition={reduced ? { duration: 0 } : motionTokens.spring.smooth}
      className={styles.questionRow}
      data-lifted={dragging ? "true" : undefined}
    >
      <div className={styles.questionLeft}>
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

        <span className={styles.orderNum}>{index + 1}</span>

        <div className={styles.questionBody}>
          <div className={styles.questionMeta}>
            <Badge tone="neutral" size="sm">
              {QUESTION_TYPE_LABELS[item.type]}
            </Badge>
            {item.sourceBankName && <span>来源 {item.sourceBankName}</span>}
          </div>
          <p className={styles.questionStem}>{item.stem}</p>
        </div>
      </div>

      <div className={styles.questionControls}>
        <div className={styles.scoreField}>
          <NumberField
            label="分值"
            size="sm"
            min={0.5}
            max={100}
            step={0.5}
            suffix=" 分"
            limitHint={false}
            value={item.score}
            onValueChange={onScoreChange}
          />
        </div>

        <ButtonGroup
          size="sm"
          label={`第 ${index + 1} 题操作`}
          items={[
            {
              id: "replace",
              label: "换一题",
              icon: (
                <RefreshCw
                  size={14}
                  strokeWidth={1.75}
                  className={replacing ? styles.spinIcon : undefined}
                  aria-hidden={true}
                />
              ),
              disabled: replacing,
              onSelect: onReplace,
            },
            {
              id: "remove",
              label: "移除题目",
              iconOnly: true,
              icon: <Trash2 size={14} strokeWidth={1.75} aria-hidden={true} />,
              onSelect: onRemove,
            },
          ]}
        />
      </div>
    </Reorder.Item>
  );
}

export function PaperDetailWorkspace({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  initialPaper,
  subjects,
  readableBanks,
}: {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  initialPaper: PaperDetailData;
  subjects: SubjectOption[];
  readableBanks: PaperBankOption[];
}) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const isDesktop = useMediaMatch("(min-width: 861px)", true);

  const [name, setName] = useState(initialPaper.name);
  const [description, setDescription] = useState(initialPaper.description ?? "");
  const [subjectId, setSubjectId] = useState<number | null>(initialPaper.subjectId);
  const [subjectName, setSubjectName] = useState(initialPaper.subject ?? "");
  const [questions, setQuestions] = useState<PaperDetailQuestionItem[]>(initialPaper.questions);
  const [saved, setSaved] = useState(initialPaper.isSaved);
  const [dirty, setDirty] = useState(false);

  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);
  const [replacingKey, setReplacingKey] = useState<string | null>(null);
  const [appendOpen, setAppendOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const shareDialogMounted = useLazyMount(shareOpen);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [railHovering, setRailHovering] = useState(false);
  const [railActivityTick, setRailActivityTick] = useState(0);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const nextKeyRef = useRef(1);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const lastScrollTopRef = useRef(0);

  const anyMobileOverlayOpen = mobileNavOpen || appendOpen || settingsOpen || shareOpen;

  function wakeRail() {
    setRailCollapsed(false);
    setRailActivityTick((t) => t + 1);
  }

  useEffect(() => {
    if (isDesktop || railCollapsed || railHovering || anyMobileOverlayOpen) return;
    const timer = window.setTimeout(() => {
      setRailCollapsed(true);
    }, RAIL_IDLE_MS);
    return () => window.clearTimeout(timer);
  }, [isDesktop, railCollapsed, railHovering, anyMobileOverlayOpen, railActivityTick]);

  function handleMobileScroll(e: React.UIEvent<HTMLDivElement>) {
    const top = e.currentTarget.scrollTop;
    const delta = top - lastScrollTopRef.current;
    lastScrollTopRef.current = top;
    setShowBackToTop(top > 180);

    if (anyMobileOverlayOpen) return;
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

  const totalScore = useMemo(
    () => Math.round(questions.reduce((sum, q) => sum + q.score, 0) * 100) / 100,
    [questions],
  );

  const typeSummary = useMemo(() => {
    const map = new Map<QType, { count: number; score: number }>();
    for (const q of questions) {
      const prev = map.get(q.type) ?? { count: 0, score: 0 };
      map.set(q.type, {
        count: prev.count + 1,
        score: Math.round((prev.score + q.score) * 100) / 100,
      });
    }
    return QUESTION_TYPES.map((t) => ({
      type: t,
      label: QUESTION_TYPE_LABELS[t],
      ...(map.get(t) ?? { count: 0, score: 0 }),
    })).filter((entry) => entry.count > 0);
  }, [questions]);

  const existingSourceIds = useMemo(
    () =>
      new Set(
        questions
          .map((q) => q.questionId ?? q.sourceId)
          .filter((id): id is number => id != null),
      ),
    [questions],
  );

  const currentSubjectColor = useMemo(() => {
    if (subjectId == null) return null;
    return subjects.find((s) => s.id === subjectId)?.color ?? null;
  }, [subjectId, subjects]);

  function handleReorder(nextItems: PaperDetailQuestionItem[]) {
    setQuestions(nextItems.map((q, i) => ({ ...q, order: i + 1 })));
    setDirty(true);
  }

  function handleKeyboardMove(index: number, delta: -1 | 1) {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= questions.length) return;
    const copy = questions.slice();
    [copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]];
    setQuestions(copy.map((q, i) => ({ ...q, order: i + 1 })));
    setDirty(true);
  }

  function updateScore(clientKey: string, nextScore: number) {
    if (!Number.isFinite(nextScore) || nextScore < 0.5) return;
    setQuestions((prev) =>
      prev.map((q) => (q.clientKey === clientKey ? { ...q, score: nextScore } : q)),
    );
    setDirty(true);
  }

  function removeQuestion(clientKey: string) {
    if (questions.length <= 1) {
      toast({ type: "error", title: "试卷至少保留 1 道题目" });
      return;
    }
    setQuestions((prev) =>
      prev
        .filter((q) => q.clientKey !== clientKey)
        .map((q, i) => ({ ...q, order: i + 1 })),
    );
    setDirty(true);
  }

  async function replaceOne(target: PaperDetailQuestionItem) {
    const poolBankIds =
      initialPaper.blueprintBankIds.length > 0
        ? initialPaper.blueprintBankIds
        : target.sourceBankId
          ? [target.sourceBankId]
          : readableBanks.map((b) => b.id);

    if (poolBankIds.length === 0) {
      toast({ type: "error", title: "暂无可用于换题的来源题库" });
      return;
    }

    setReplacingKey(target.clientKey);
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
            type: target.type,
            difficulty: null,
            count: 1,
            score: target.score,
          },
          excludeQuestionIds: excludeIds,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "换题失败");
      }

      const freshKey = `replaced-${nextKeyRef.current++}`;
      setQuestions((prev) =>
        prev.map((q) =>
          q.clientKey === target.clientKey
            ? {
                clientKey: freshKey,
                questionId: json.data.questionId,
                sourceId: json.data.questionId,
                sourceBankId: json.data.bankId,
                sourceBankName: json.data.bankName,
                order: q.order,
                score: q.score,
                type: json.data.type,
                stem: json.data.stem,
                analysis: null,
              }
            : q,
        ),
      );
      setDirty(true);
      toast({ type: "success", title: `第 ${target.order} 题已替换为新题，记得保存修改` });
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "换题失败" });
    } finally {
      setReplacingKey(null);
    }
  }

  function handleAppendCandidate(
    candidate: BankQuestionCandidate,
    bankId: number,
    bankName: string | null,
  ) {
    const freshKey = `added-${nextKeyRef.current++}`;
    setQuestions((prev) => [
      ...prev,
      {
        clientKey: freshKey,
        questionId: candidate.id,
        sourceId: candidate.id,
        sourceBankId: bankId,
        sourceBankName: bankName,
        order: prev.length + 1,
        score: 2,
        type: candidate.type,
        stem: candidate.stem,
        analysis: candidate.analysis,
      },
    ]);
    setDirty(true);
    toast({ type: "success", title: "已追加至试卷末尾" });
  }

  async function saveChanges() {
    if (!name.trim()) {
      toast({ type: "error", title: "试卷名称不能为空" });
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim() || null,
        questions: questions.map((q) => ({
          ...(q.id ? { id: q.id } : { questionId: q.questionId! }),
          score: q.score,
        })),
      };
      if (initialPaper.canChangeSubject) {
        payload.subjectId = subjectId;
        payload.subjectName = subjectName.trim() || null;
      }

      const res = await fetch(`/api/papers/${initialPaper.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "保存失败");
      }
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
            clientKey: `pq-${q.id}`,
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
      setDirty(false);
      toast({ type: "success", title: "试卷编排已保存" });
      router.refresh();
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "保存失败" });
    } finally {
      setSaving(false);
    }
  }

  async function toggleSavePaper() {
    const res = await fetch(`/api/papers/${initialPaper.id}/save`, {
      method: saved ? "DELETE" : "POST",
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      const msg = json?.error?.message ?? "操作失败";
      toast({ type: "error", title: msg });
      throw new Error(msg);
    }
    const nextSaved = !saved;
    setSaved(nextSaved);
    toast({ type: "success", title: nextSaved ? "已收藏至「我的试卷」" : "已取消收藏" });
  }

  async function copyPaper() {
    setCopying(true);
    try {
      const res = await fetch(`/api/papers/${initialPaper.id}/copy`, { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "复制失败");
      }
      toast({ type: "success", title: "已复制为个人私有副本，正在打开" });
      router.push(teacherRoutes.paperDetail(json.data.id));
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "复制失败" });
      setCopying(false);
    }
  }

  const subjectOptions = useMemo(
    () => [
      { value: "__none__", label: "未归类" },
      ...subjects.map((s) => ({ value: String(s.id), label: s.name })),
    ],
    [subjects],
  );

  const shareSummaryText = formatShareSummaryText({
    origin: initialPaper.isOwner ? "own" : "shared",
    accessRole: initialPaper.accessRole,
    ownerName: initialPaper.ownerName,
    departmentShareNames: initialPaper.departmentShareNames,
    memberCount: initialPaper.membersPreview.length,
  });

  const collaboratorAvatars = buildCollaboratorAvatars(
    { name: initialPaper.ownerName, departmentName: initialPaper.ownerDepartmentName },
    initialPaper.membersPreview,
  );

  const settingsPanelBody = (
    <div className={styles.panelSection}>
      <div className={styles.panelSection}>
        <p className={styles.panelHeading}>题型与分值分布</p>
        <div className={styles.typeSummaryList}>
          {typeSummary.map((t) => (
            <div key={t.type} className={styles.typeSummaryRow}>
              <span>{t.label}</span>
              <span className={styles.typeSummaryVal}>
                {t.count} 题 · {t.score} 分
              </span>
            </div>
          ))}
        </div>
        <p className={styles.panelNote}>修改本试卷仅影响新发布考试，不影响历史已发布考试快照。</p>
      </div>

      {initialPaper.canWrite ? (
        <div className={styles.panelSection}>
          <p className={styles.panelHeading}>试卷属性</p>

          <Input
            label="试卷名称"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
            maxLength={80}
          />

          {initialPaper.canChangeSubject ? (
            <Combobox
              label="所属科目"
              placeholder="搜索或选择科目..."
              options={subjectOptions}
              value={subjectId !== null ? String(subjectId) : "__none__"}
              onValueChange={(val) => {
                if (!val || val === "__none__") {
                  setSubjectId(null);
                  setSubjectName("");
                } else {
                  const found = subjects.find((s) => String(s.id) === val);
                  setSubjectId(found ? found.id : null);
                  setSubjectName(found ? found.name : "");
                }
                setDirty(true);
              }}
            />
          ) : (
            <div className={styles.readonlyRow}>
              <span className={styles.readonlyLabel}>所属科目</span>
              <span className={styles.readonlyValue}>
                {subjectName || "未归类"}（外系部不可修改）
              </span>
            </div>
          )}

          <Textarea
            label="说明（可选）"
            value={description}
            rows={2}
            onChange={(e) => {
              setDescription(e.target.value);
              setDirty(true);
            }}
            placeholder="补充试卷用途或命题备注"
          />
        </div>
      ) : (
        <div className={styles.panelSection}>
          <p className={styles.panelHeading}>试卷信息</p>
          <div className={styles.readonlyRow}>
            <span className={styles.readonlyLabel}>创建教师</span>
            <span className={styles.readonlyValue}>{initialPaper.ownerName}</span>
          </div>
          <div className={styles.readonlyRow}>
            <span className={styles.readonlyLabel}>所属科目</span>
            <span className={styles.readonlyValue}>
              {currentSubjectColor && (
                <span
                  className={styles.subjectDot}
                  style={{ backgroundColor: currentSubjectColor }}
                  aria-hidden="true"
                />
              )}
              <span>{subjectName || "未归类"}</span>
            </span>
          </div>
          <div className={styles.readonlyRow}>
            <span className={styles.readonlyLabel}>共享范围</span>
            <span className={styles.readonlyValue}>{shareSummaryText}</span>
          </div>
          {description && <p className={styles.panelNote}>{description}</p>}
        </div>
      )}
    </div>
  );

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
        setMobileNavOpen((prev) => !prev);
      },
    },
    {
      id: "settings",
      label: "试卷设置",
      icon: <SlidersHorizontal size={20} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: () => {
        wakeRail();
        setMobileNavOpen(false);
        setSettingsOpen(true);
      },
    },
    ...(initialPaper.canWrite
      ? [
          {
            id: "append",
            label: "从题库补题",
            icon: <Plus size={20} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              wakeRail();
              setMobileNavOpen(false);
              setAppendOpen(true);
            },
          } satisfies FloatingButtonGroupItem,
          {
            id: "save",
            label: dirty ? "保存修改" : "已保存",
            icon: <Save size={20} strokeWidth={1.75} aria-hidden={true} />,
            pressed: dirty,
            onSelect: () => {
              wakeRail();
              if (dirty && !saving) void saveChanges();
            },
          } satisfies FloatingButtonGroupItem,
        ]
      : [
          {
            id: "publish",
            label: "发布考试",
            icon: <Send size={20} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              wakeRail();
              router.push(teacherRoutes.publishExam(initialPaper.id));
            },
          } satisfies FloatingButtonGroupItem,
        ]),
  ];

  const mainColumns = (
    <div className={styles.columns}>
      <div className={styles.mainColumn}>
        <section className={styles.sectionCard} aria-label="试卷题目编排">
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>题目编排</h2>
            {initialPaper.canWrite && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={readableBanks.length === 0}
                onClick={() => setAppendOpen(true)}
              >
                <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
                <span>从题库补题</span>
              </Button>
            )}
          </div>

          {initialPaper.canWrite ? (
            <Reorder.Group
              axis="y"
              values={questions}
              onReorder={handleReorder}
              className={styles.questionList}
            >
              {questions.map((q, idx) => (
                <EditableQuestionRow
                  key={q.clientKey}
                  item={q}
                  index={idx}
                  total={questions.length}
                  replacing={replacingKey === q.clientKey}
                  onKeyboardMove={handleKeyboardMove}
                  onScoreChange={(score) => updateScore(q.clientKey, score)}
                  onReplace={() => void replaceOne(q)}
                  onRemove={() => removeQuestion(q.clientKey)}
                />
              ))}
            </Reorder.Group>
          ) : (
            <ul className={styles.questionList}>
              {questions.map((q, idx) => (
                <li key={q.clientKey} className={styles.questionRow}>
                  <div className={styles.questionLeft}>
                    <span className={styles.orderNum}>{idx + 1}</span>
                    <div className={styles.questionBody}>
                      <div className={styles.questionMeta}>
                        <Badge tone="neutral" size="sm">
                          {QUESTION_TYPE_LABELS[q.type]}
                        </Badge>
                        {q.sourceBankName && <span>来源 {q.sourceBankName}</span>}
                      </div>
                      <p className={styles.questionStem}>{q.stem}</p>
                    </div>
                  </div>
                  <span className={styles.readonlyScore}>{q.score} 分</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <aside className={styles.settingsAside} aria-label="试卷设置与汇总">
        {settingsPanelBody}
      </aside>
    </div>
  );

  return (
    <TeacherShell
      userName={userName}
      userUsername={userUsername}
      userDepartmentName={userDepartmentName}
      isAdmin={isAdmin}
      activeNav="papers"
      mobileNavOpen={mobileNavOpen}
      onMobileNavOpenChange={setMobileNavOpen}
      mobileBackHref={teacherRoutes.papers()}
      mobileBackLabel="返回试卷管理"
    >
      <div className={styles.workspace}>
        <header className={styles.pageHeader}>
          <div className={styles.breadcrumbRow}>
            <Breadcrumb
              ariaLabel="试卷导航"
              items={[
                { label: "试卷管理", href: teacherRoutes.papers() },
                { label: name || "未命名试卷" },
              ]}
            />
            <div className={styles.mobileHeaderRight}>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="共享设置"
                onClick={() => setShareOpen(true)}
              >
                <Share2 size={15} strokeWidth={1.75} aria-hidden={true} />
              </Button>
              <MobileUserMenuButton />
            </div>
          </div>

          <div className={styles.headerMain}>
            <div className={styles.titleBlock}>
              <div className={styles.titleLine}>
                <h1 className={styles.pageTitle}>{name || "未命名试卷"}</h1>
              </div>

              <div className={styles.metaLine}>
                <span>
                  共 <span className={styles.metaNum}>{questions.length}</span> 题
                </span>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span>
                  总分 <span className={styles.metaNum}>{totalScore}</span> 分
                </span>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span>
                  已发布 <span className={styles.metaNum}>{initialPaper.publishedCount}</span> 场考试
                </span>
                <span className={styles.metaDot} aria-hidden="true">
                  ·
                </span>
                <span>{shareSummaryText}</span>
                {dirty && (
                  <>
                    <span className={styles.metaDot} aria-hidden="true">
                      ·
                    </span>
                    <span className={styles.dirtyMark}>有未保存改动</span>
                  </>
                )}
              </div>
            </div>

            <div className={styles.desktopActions}>
              <button
                type="button"
                className={styles.collabClusterBtn}
                onClick={() => setShareOpen(true)}
                aria-label="查看或管理协作成员"
                title="查看或管理共享设置"
              >
                <AvatarGroup
                  members={collaboratorAvatars}
                  max={4}
                  size="sm"
                  label="试卷协作成员"
                />
              </button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setShareOpen(true)}
              >
                <Share2 size={14} strokeWidth={1.75} aria-hidden={true} />
                <span>共享</span>
              </Button>

              <span className={styles.settingsTriggerNarrow}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSettingsOpen(true)}
                >
                  <SlidersHorizontal size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>试卷设置</span>
                </Button>
              </span>

              <ButtonGroup
                size="sm"
                label="试卷操作"
                items={[
                  {
                    id: "copy",
                    label: copying ? "复制中" : "复制为新试卷",
                    icon: <Copy size={16} strokeWidth={1.75} aria-hidden={true} />,
                    disabled: copying,
                    onSelect: () => void copyPaper(),
                  },
                  ...(!initialPaper.canWrite
                    ? []
                    : [
                        {
                          id: "publish",
                          label: "发布考试",
                          icon: <Send size={16} strokeWidth={1.75} aria-hidden={true} />,
                          href: teacherRoutes.publishExam(initialPaper.id),
                        },
                      ]),
                ]}
              />

              {!initialPaper.isOwner && (
                <ActionSwap
                  size="sm"
                  value={saved ? "saved" : "unsaved"}
                  failureLabel="请重试"
                  states={[
                    {
                      id: "unsaved",
                      label: "收藏引用",
                      icon: <Bookmark size={16} strokeWidth={1.75} aria-hidden={true} />,
                      tone: "neutral",
                      pendingLabel: "收藏中",
                    },
                    {
                      id: "saved",
                      label: "已收藏",
                      icon: <BookmarkCheck size={16} strokeWidth={1.75} aria-hidden={true} />,
                      tone: "accent",
                      pendingLabel: "取消中",
                    },
                  ]}
                  onAction={() => toggleSavePaper()}
                />
              )}

              {initialPaper.canWrite ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={saving}
                  disabled={saving || !dirty}
                  onClick={() => void saveChanges()}
                >
                  <Save size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>{dirty ? "保存编排修改" : "已保存"}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => router.push(teacherRoutes.publishExam(initialPaper.id))}
                >
                  <Send size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>发布考试</span>
                </Button>
              )}
            </div>
          </div>
        </header>

        {isDesktop ? (
          mainColumns
        ) : (
          <ScrollArea
            className={styles.mobileScrollArea}
            viewportClassName={styles.mobileScrollViewport}
            viewportRef={mobileScrollRef}
            fade={18}
            label="试卷题目滚动区域"
            onScroll={handleMobileScroll}
          >
            {mainColumns}
          </ScrollArea>
        )}
      </div>

      <div
        className={styles.floatingRail}
        onPointerEnter={() => setRailHovering(true)}
        onPointerLeave={() => setRailHovering(false)}
        onFocus={() => setRailActivityTick((t) => t + 1)}
      >
        <AnimatePresence>
          {!isDesktop && showBackToTop && !mobileNavOpen && (
            <m.button
              key="back-to-top"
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
              key="rail-collapsed"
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
            </m.button>
          ) : (
            <m.div
              key="rail-expanded"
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
                label="试卷详情快捷操作栏"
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

      {/* 试卷设置抽屉 / 底部表单 */}
      {isDesktop ? (
        <Drawer open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DrawerContent side="right" title="试卷设置" description="查看题型汇总或编辑试卷属性。">
            {settingsPanelBody}
          </DrawerContent>
        </Drawer>
      ) : (
        <BottomSheet
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          title="试卷设置"
          detents={[0.72, 0.94]}
          closeLabel="关闭"
        >
          {settingsPanelBody}
        </BottomSheet>
      )}

      {/* 从题库检索补题抽屉 / 底部表单 */}
      {isDesktop ? (
        <Drawer open={appendOpen} onOpenChange={setAppendOpen}>
          <DrawerContent
            side="right"
            title="从题库检索补题"
            description="选择题库并搜索关键词，点击即可加入试卷末尾。"
          >
            <AppendQuestionContent
              banks={readableBanks}
              existingSourceIds={existingSourceIds}
              onAppend={handleAppendCandidate}
            />
          </DrawerContent>
        </Drawer>
      ) : (
        <BottomSheet
          open={appendOpen}
          onOpenChange={setAppendOpen}
          title="从题库检索补题"
          description="选择题库并加入试卷末尾。"
          detents={[0.76, 0.94]}
          closeLabel="关闭"
        >
          <AppendQuestionContent
            banks={readableBanks}
            existingSourceIds={existingSourceIds}
            onAppend={handleAppendCandidate}
          />
        </BottomSheet>
      )}
      {/* 共享设置弹窗 */}
      {shareDialogMounted && (
        <ResourceShareDialog
          open={shareOpen}
          onOpenChange={setShareOpen}
          resourceKind="paper"
          resourceId={initialPaper.id}
          resourceName={name || initialPaper.name}
          onChanged={({ left }) => {
            if (left) {
              router.push(teacherRoutes.papers());
            } else {
              router.refresh();
            }
          }}
        />
      )}
    </TeacherShell>
  );
}
