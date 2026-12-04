"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import type { StudentAttemptDetail, StudentRow } from "@/lib/stats";
import { formatExamDateTime } from "./types";
import styles from "./student-attempt-panel.module.css";

function fmtScore(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function formatStudentAnswer(type: string, val: unknown, isAnswer: boolean): string {
  if (val == null) return "未作答";
  if (type === "FILL_BLANK") {
    const arr = Array.isArray(val) ? val : [];
    if (arr.length === 0) return "未作答";
    return arr
      .map((slot, i) => {
        if (isAnswer) {
          const text = Array.isArray(slot) ? slot.join(" / ") : String(slot ?? "");
          return `空${i + 1}: ${text || "（空）"}`;
        }
        const text =
          typeof slot === "string"
            ? slot
            : Array.isArray(slot)
              ? String(slot[0] ?? "")
              : "";
        return `空${i + 1}: ${text || "（未填）"}`;
      })
      .join("；");
  }
  const arr = Array.isArray(val) ? (val as string[]) : [];
  if (arr.length === 0) return "未作答";
  if (type === "TRUE_FALSE") return arr[0] === "T" ? "正确" : "错误";
  return arr.join("、");
}

function AttemptDetailBody({
  examId,
  maxScore,
  student,
}: {
  examId: number;
  maxScore: number;
  student: StudentRow;
}) {
  const [detail, setDetail] = useState<StudentAttemptDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"wrong" | "all">("wrong");
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/exams/${examId}/students/${student.studentId}`);
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "加载作答详情失败");
        }
        if (!cancelled) {
          setDetail(json.data as StudentAttemptDetail);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "加载作答详情失败");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [examId, student.studentId, reloadTick]);

  const wrongQuestions = useMemo(
    () => (detail ? detail.questions.filter((q) => !q.isCorrect) : []),
    [detail],
  );

  const visibleQuestions = useMemo(() => {
    if (!detail) return [];
    return viewMode === "wrong" ? wrongQuestions : detail.questions;
  }, [detail, viewMode, wrongQuestions]);

  if (loading) {
    return (
      <div className={styles.skeletonList} aria-label="正在加载答卷详情">
        <Skeleton lines={2} label="正在加载成绩摘要" />
        <Skeleton lines={3} label="正在加载题目作答" />
        <Skeleton lines={3} label="正在加载题目作答" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.wrap}>
        <Alert tone="danger" title="无法加载学生答卷">
          {error}
        </Alert>
        <div className={styles.retryRow}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setError(null);
              setDetail(null);
              setReloadTick((t) => t + 1);
            }}
          >
            <RotateCcw size={16} strokeWidth={1.75} aria-hidden={true} />
            <span>重试加载</span>
          </Button>
        </div>
      </div>
    );
  }

  if (!detail) return null;

  return (
    <div className={styles.wrap}>
      <div className={styles.summaryBox}>
        <span className={styles.summaryScore}>
          {fmtScore(detail.score)} / {fmtScore(maxScore)} 分
        </span>
        <span className={styles.summaryNum}>第 {detail.attemptNo} 次作答</span>
        <span className={styles.summaryNum}>
          错题 {wrongQuestions.length} / {detail.questions.length} 题
        </span>
        {detail.submittedAt && (
          <span className={styles.summaryNum}>
            提交于 {formatExamDateTime(detail.submittedAt)}
          </span>
        )}
      </div>

      <div className={styles.filterRow}>
        <SegmentedControl
          label="题目筛选"
          fullWidth
          className={styles.segmented}
          value={viewMode}
          onValueChange={(next) => setViewMode(next as "wrong" | "all")}
          options={[
            { value: "wrong", label: `仅看错题（${wrongQuestions.length}）` },
            { value: "all", label: `全部题目（${detail.questions.length}）` },
          ]}
        />
      </div>

      {visibleQuestions.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="全部答对，暂无错题"
          description="可切换到「全部题目」核对每道题作答记录。"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setViewMode("all")}
            >
              查看全部题目
            </Button>
          }
        />
      ) : (
        <div className={styles.questionList}>
          {visibleQuestions.map((q) => (
            <div
              key={q.id}
              className={styles.questionItem}
              data-correct={q.isCorrect ? "true" : "false"}
            >
              <div className={styles.itemHead}>
                <span className={styles.itemHeadLeft}>
                  <span
                    className={styles.statusIcon}
                    data-correct={q.isCorrect ? "true" : "false"}
                    aria-hidden="true"
                  >
                    {q.isCorrect ? (
                      <CheckCircle2 size={16} strokeWidth={1.75} />
                    ) : (
                      <XCircle size={16} strokeWidth={1.75} />
                    )}
                  </span>
                  <span>
                    第 {q.order} 题 · {QUESTION_TYPE_LABELS[q.type as QType] ?? q.type}
                  </span>
                </span>
                <span
                  className={styles.scoreGot}
                  data-correct={q.isCorrect ? "true" : "false"}
                >
                  {q.isCorrect ? `+${fmtScore(q.scoreGot)}` : `0 / ${fmtScore(q.score)}`} 分
                </span>
              </div>

              <p className={styles.stemText}>
                {q.stem.replace(/_{4}|\{\{\d+\}\}/g, "____")}
              </p>

              <div className={styles.answerBlock}>
                <div>
                  <span className={styles.answerLabel}>该生答案：</span>
                  <span
                    className={styles.answerVal}
                    data-tone={q.isCorrect ? "success" : "danger"}
                  >
                    {formatStudentAnswer(q.type, q.chosen, false)}
                  </span>
                </div>
                {!q.isCorrect && (
                  <div>
                    <span className={styles.answerLabel}>正确答案：</span>
                    <span className={styles.answerVal} data-tone="success">
                      {formatStudentAnswer(q.type, q.answer, true)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudentAttemptPanel({
  examId,
  maxScore,
  student,
  isDesktop,
  onClose,
}: {
  examId: number;
  maxScore: number;
  student: StudentRow | null;
  isDesktop: boolean;
  onClose: () => void;
}) {
  const renderedStudent = useDrawerItem(student);
  const title = renderedStudent
    ? `${renderedStudent.name} · ${renderedStudent.studentNo}`
    : "学生答卷详情";
  const description = renderedStudent?.className
    ? `${renderedStudent.className} · 最近一次已提交作答`
    : "最近一次已提交作答";

  if (isDesktop) {
    return (
      <Drawer open={student !== null} onOpenChange={(open) => !open && onClose()}>
        <DrawerContent side="right" title={title} description={description}>
          {renderedStudent && (
            <AttemptDetailBody
              key={renderedStudent.studentId}
              examId={examId}
              maxScore={maxScore}
              student={renderedStudent}
            />
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <BottomSheet
      open={student !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={description}
      detents={[0.78, 0.95]}
      closeLabel="关闭"
    >
      {renderedStudent && (
        <AttemptDetailBody
          key={renderedStudent.studentId}
          examId={examId}
          maxScore={maxScore}
          student={renderedStudent}
        />
      )}
    </BottomSheet>
  );
}
