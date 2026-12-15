import type { QType } from "@/lib/question";

export type ExamLifecycleStatus = "active" | "closed" | "archived";

export type ExamSummary = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  paperId: number | null;
  paperName: string | null;
  allowRepeat: boolean;
  repeatLimit: number | null;
  deadline: string | null;
  closedAt: string | null;
  timeLimitSec: number | null;
  questionCount: number;
  attemptCount: number;
  inProgressCount: number;
  classes: { id: number; name: string }[];
  createdAt: string;
  deletedAt: string | null;
};

export function isExamDeadlineExpired(deadline: string | null, nowMs: number): boolean {
  return Boolean(deadline && new Date(deadline).getTime() <= nowMs);
}

export function computeExamStatus(
  e: {
    deletedAt?: string | null;
    isArchived?: boolean;
    closedAt: string | null;
    deadline: string | null;
  },
  nowMs: number,
): ExamLifecycleStatus {
  if (e.isArchived || e.deletedAt) return "archived";
  if (e.closedAt || isExamDeadlineExpired(e.deadline, nowMs)) return "closed";
  return "active";
}

export type ExamClassOption = {
  id: number;
  name: string;
};

export type WizardPaperOption = {
  id: number;
  name: string;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  subjectDepartmentName?: string | null;
  ownerName: string;
  origin: "own" | "saved" | "shared";
  questionCount: number;
  totalScore: number;
};

export type WizardClassOption = {
  id: number;
  name: string;
  studentCount: number;
};

export type PaperPreviewQuestion = {
  id: number;
  order: number;
  score: number;
  type: QType;
  stem: string;
  sourceBankName: string | null;
};

export type PaperPreviewDetail = {
  id: number;
  name: string;
  description: string | null;
  subject: string | null;
  ownerName: string;
  totalScore: number;
  questions: PaperPreviewQuestion[];
};

export function formatExamDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/** 仅在点击事件中调用，避免首屏渲染出现时间漂移 */
export function buildPresetDeadlineDate(daysOffset: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + daysOffset);
  return d;
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function formatDeadlineDisplay(date: Date | undefined, time: string): string {
  if (!date) return "不限截止";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d} ${time || "23:59"}`;
}

export function combineDeadlineToIso(date: Date | undefined, time: string): string | null {
  if (!date) return null;
  const [hhRaw, mmRaw] = (time || "23:59").split(":");
  const hh = Number(hhRaw);
  const mm = Number(mmRaw);
  const combined = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number.isFinite(hh) ? hh : 23,
    Number.isFinite(mm) ? mm : 59,
    0,
    0,
  );
  return combined.toISOString();
}
