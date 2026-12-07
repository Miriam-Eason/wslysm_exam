"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type StudentExamStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "EXPIRED_MISSED";

export interface StudentExamItem {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  questionCount: number;
  deadline: string | null;
  closedAt?: string | null;
  isManuallyClosed?: boolean;
  hasInProgressDraft?: boolean;
  isExpired: boolean;
  timeLimitSec: number | null;
  allowRepeat: boolean;
  repeatLimit: number | null;
  status: StudentExamStatus;
  inProgressAttemptId: number | null;
  submittedCount: number;
  canRepeat: boolean;
  canViewResult: boolean;
  remaining: number | null;
  latestScore: number | null;
  latestAttemptId: number | null;
  completedAt: string | null;
  createdAt: string;
}

export function formatDeadlineRelative(iso: string, nowMs: number): string {
  const diff = new Date(iso).getTime() - nowMs;
  if (diff <= 0) return "已截止";
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diff / 60000));
    return `${mins} 分钟后截止`;
  }
  if (hours < 24) return `${hours} 小时后截止`;
  const days = Math.floor(hours / 24);
  return `${days} 天后截止`;
}

export function formatTimeLimit(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} 分钟`;
  const rem = m % 60;
  return `${Math.floor(m / 60)} 小时${rem ? ` ${rem} 分` : ""}`;
}

export function formatCompletedAt(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.getFullYear() !== now.getFullYear()) {
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${time}`;
  }
  if (d.toDateString() === now.toDateString()) return `今天 ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `昨天 ${time}`;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${time}`;
}

export function StudentExamCard({
  exam,
  showSubject = false,
}: {
  exam: StudentExamItem;
  showSubject?: boolean;
}) {
  const router = useRouter();
  const [renderedAt] = useState(() => Date.now());
  const isPractice = exam.type === "PRACTICE";

  const statusConfig: Record<
    StudentExamStatus,
    { label: string; color: string; bg: string }
  > = {
    NOT_STARTED: {
      label: "未开始",
      color: "#575f66",
      bg: "rgba(87,95,102,0.08)",
    },
    IN_PROGRESS: {
      label: "进行中",
      color: "#007aff",
      bg: "rgba(0,122,255,0.10)",
    },
    SUBMITTED: {
      label: "已完成",
      color: "#18794e",
      bg: "rgba(52,199,89,0.12)",
    },
    EXPIRED_MISSED: exam.hasInProgressDraft
      ? {
          label: "已结束 · 进度已保留",
          color: "#9a6700",
          bg: "rgba(245,158,11,0.12)",
        }
      : {
          label: exam.isManuallyClosed ? "已结束 · 未交" : "已截止 · 未交",
          color: "#c62828",
          bg: "rgba(255,59,48,0.10)",
        },
  };

  const badge = statusConfig[exam.status];
  const deadlineMs = exam.deadline ? new Date(exam.deadline).getTime() : null;
  const deadlineUrgent =
    deadlineMs !== null &&
    !exam.isExpired &&
    deadlineMs - renderedAt <= 48 * 3600000;

  const handlePrimaryAction = () => {
    if (exam.status === "EXPIRED_MISSED") return;
    if (exam.status === "SUBMITTED" && !exam.canRepeat) {
      if (exam.latestAttemptId) {
        router.push(
          `/student/exams/${exam.id}/result?attemptId=${exam.latestAttemptId}`,
        );
      }
      return;
    }
    router.push(`/student/exams/${exam.id}`);
  };

  const primaryLabel =
    exam.status === "IN_PROGRESS"
      ? "继续作答"
      : exam.status === "SUBMITTED" && exam.canRepeat
        ? "重新作答"
        : exam.status === "NOT_STARTED"
          ? isPractice
            ? "开始练习"
            : "开始考试"
          : exam.status === "SUBMITTED"
            ? "查看成绩"
            : exam.hasInProgressDraft || exam.isManuallyClosed
              ? "已结束"
              : "已截止";

  return (
    <div
      className="overflow-hidden rounded-3xl"
      style={{
        background:
          exam.status === "EXPIRED_MISSED"
            ? "rgba(255,255,255,0.58)"
            : "rgba(255,255,255,0.78)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "1px solid rgba(255,255,255,0.65)",
        boxShadow: "0 2px 20px -2px rgba(0,122,255,0.06)",
      }}
    >
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  color: isPractice ? "#9e3d00" : "#004493",
                  background: isPractice
                    ? "rgba(158,61,0,0.08)"
                    : "rgba(0,68,147,0.08)",
                }}
              >
                {isPractice ? "练习" : "考试"}
              </span>
              {showSubject && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    background: `${exam.subjectColor}14`,
                    color: exam.subjectColor,
                  }}
                >
                  {exam.subjectName}
                </span>
              )}
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ color: badge.color, background: badge.bg }}
              >
                {badge.label}
              </span>
              {exam.status === "SUBMITTED" && exam.isExpired && (
                <span
                  className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    color: "#6b7280",
                    background: "rgba(107,114,128,0.1)",
                  }}
                >
                  {exam.isManuallyClosed ? "已结束" : "已截止"}
                </span>
              )}
            </div>
            <h3 className="mt-2 line-clamp-2 text-[16px] font-semibold leading-snug text-on-surface">
              {exam.name}
            </h3>
          </div>

          {exam.status === "SUBMITTED" && exam.latestScore !== null && (
            <div className="flex flex-shrink-0 flex-col items-end">
              <span className="text-[22px] font-bold leading-none tabular-nums text-primary">
                {Number.isInteger(exam.latestScore)
                  ? exam.latestScore
                  : exam.latestScore.toFixed(1)}
              </span>
              <span className="mt-0.5 text-[10px] text-secondary">分</span>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-[12.5px] text-secondary">
          <span>{exam.questionCount} 题</span>
          {exam.status === "SUBMITTED" ? (
            <>
              {exam.completedAt && (
                <span>{formatCompletedAt(exam.completedAt)} 提交</span>
              )}
              {exam.submittedCount > 1 && <span>已做 {exam.submittedCount} 次</span>}
            </>
          ) : exam.status === "EXPIRED_MISSED" ? (
            exam.hasInProgressDraft ? (
              <span>已暂停开放，等待重新开放</span>
            ) : exam.isManuallyClosed ? (
              exam.closedAt && <span>已于 {formatCompletedAt(exam.closedAt)} 结束</span>
            ) : (
              exam.deadline && <span>已于 {formatCompletedAt(exam.deadline)} 截止</span>
            )
          ) : (
            <>
              {exam.deadline && (
                <span
                  className={deadlineUrgent ? "font-medium" : undefined}
                  style={deadlineUrgent ? { color: "#e5484d" } : undefined}
                >
                  {formatDeadlineRelative(exam.deadline, renderedAt)}
                </span>
              )}
              {exam.timeLimitSec && (
                <span>限时 {formatTimeLimit(exam.timeLimitSec)}</span>
              )}
            </>
          )}
          {!exam.isExpired && exam.allowRepeat && exam.remaining !== null && (
            <span>剩余 {exam.remaining} 次</span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          {exam.status === "SUBMITTED" &&
            exam.canRepeat &&
            exam.latestAttemptId && (
              <Link
                href={`/student/exams/${exam.id}/result?attemptId=${exam.latestAttemptId}`}
                prefetch={false}
                className="rounded-xl px-3 py-2 text-[13px] font-medium text-primary transition hover:bg-primary/5"
              >
                查看成绩
              </Link>
            )}

          {exam.status === "EXPIRED_MISSED" ? (
            <span className="rounded-xl bg-surface-container px-4 py-2 text-[13px] font-medium text-secondary">
              {exam.hasInProgressDraft || exam.isManuallyClosed ? "已结束" : "已截止"}
            </span>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="rounded-xl px-4 py-2 text-[13px] font-semibold text-white transition active:scale-95"
              style={{
                background:
                  exam.status === "SUBMITTED" && !exam.canRepeat
                    ? "rgba(0,122,255,0.12)"
                    : "linear-gradient(135deg, #007aff 0%, #0058bc 100%)",
                color:
                  exam.status === "SUBMITTED" && !exam.canRepeat
                    ? "#0058bc"
                    : "#fff",
              }}
            >
              {primaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
