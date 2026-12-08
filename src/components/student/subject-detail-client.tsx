"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { StudentTabBar } from "@/components/student/student-tab-bar";
import {
  StudentExamCard,
  type StudentExamItem,
} from "@/components/student/exam-card";

type QType = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "FILL_BLANK";
type PracticeRange = "all" | "unseen" | "wrong";

const TYPE_LABEL: Record<QType, string> = {
  SINGLE_CHOICE: "单选",
  MULTIPLE_CHOICE: "多选",
  TRUE_FALSE: "判断",
  FILL_BLANK: "填空",
};

const BLANK_RE = /_{4}|\{\{[\d]+\}\}/g;

interface SubjectExamsPayload {
  subject: {
    key: string;
    subjectId: number | null;
    name: string;
    color: string;
  };
  counts: { all: number; exam: number; practice: number };
  todo: StudentExamItem[];
  history: StudentExamItem[];
  hasSelfPractice: boolean;
  practiceQuestionCount: number;
}

interface ChapterItem {
  unitKey: string;
  chapterId: number | null;
  label: string;
  total: number;
  matched: number;
  mastered: number;
  wrong: number;
  unseen: number;
  flagged: number;
}

interface ChaptersPayload {
  range: PracticeRange;
  totalQuestions: number;
  masteredCount: number;
  wrongCount: number;
  unseenCount: number;
  flaggedCount: number;
  matchedTotal: number;
  chapters: ChapterItem[];
}

interface PracticeQuestion {
  id: number;
  type: QType;
  stem: string;
  options: { key: string; text: string }[] | null;
  blankCount?: number;
  difficulty: string;
  chapterId: number | null;
  unit: string | null;
  knowledgePoint: string | null;
  progress: {
    attemptCount: number;
    correctCount: number;
    lastResult: boolean | null;
    isMastered: boolean;
    isFlagged: boolean;
    lastPracticedAt: string | null;
  };
}

interface RevealedResult {
  isCorrect: boolean;
  answer: unknown;
  analysis: string | null;
}

function getBlankCount(q: PracticeQuestion): number {
  const inline = (q.stem.match(BLANK_RE) ?? []).length;
  if (inline > 0) return inline;
  return q.blankCount && q.blankCount > 0 ? q.blankCount : 1;
}

function hasValidChosen(q: PracticeQuestion, chosen: string[] | undefined): boolean {
  if (!chosen || chosen.length === 0) return false;
  if (q.type === "FILL_BLANK") {
    return chosen.some((s) => s.trim().length > 0);
  }
  return true;
}

function formatRevealedAnswer(type: QType, answer: unknown): string {
  if (!Array.isArray(answer)) return "—";
  if (type === "TRUE_FALSE") {
    return answer[0] === "T" ? "正确" : answer[0] === "F" ? "错误" : String(answer[0] ?? "—");
  }
  if (type === "FILL_BLANK") {
    return (answer as string[][])
      .map((alts, i) => `空${i + 1}: ${Array.isArray(alts) ? alts.join(" / ") : String(alts)}`)
      .join("；");
  }
  return (answer as string[]).join("、");
}

export function SubjectDetailClient({
  subjectKey,
  initialTab,
}: {
  subjectKey: string;
  initialTab?: "tasks" | "practice";
}) {
  const [mainTab, setMainTab] = useState<"tasks" | "practice">(
    initialTab === "practice" ? "practice" : "tasks",
  );
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [subjectData, setSubjectData] = useState<SubjectExamsPayload | null>(null);

  // 任务列表筛选与折叠状态
  const [typeFilter, setTypeFilter] = useState<"all" | "exam" | "practice">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [historyExpanded, setHistoryExpanded] = useState(false);

  // 自主刷题章节列表状态
  const [practiceRange, setPracticeRange] = useState<PracticeRange>("all");
  const [chaptersLoading, setChaptersLoading] = useState(initialTab === "practice");
  const [chaptersData, setChaptersData] = useState<ChaptersPayload | null>(null);

  // 自主刷题作答会话状态
  const [practiceView, setPracticeView] = useState<"chapters" | "session">("chapters");
  const [selectedChapter, setSelectedChapter] = useState<string>("all");
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionQuestions, setSessionQuestions] = useState<PracticeQuestion[]>([]);
  const [sessionTotal, setSessionTotal] = useState(0);
  const [hasMoreQuestions, setHasMoreQuestions] = useState(false);
  const [loadingMoreQuestions, setLoadingMoreQuestions] = useState(false);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [drafts, setDrafts] = useState<Record<number, string[]>>({});
  const [revealed, setRevealed] = useState<Record<number, RevealedResult>>({});
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [togglingFlag, setTogglingFlag] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const activeAccumMsRef = useRef(0);
  const activeStartMsRef = useRef<number | null>(null);
  const sessionEpochRef = useRef(0);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/student/subjects/${encodeURIComponent(subjectKey)}/exams`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (json.ok) setSubjectData(json.data);
        else setTasksError(json.error?.message ?? "加载科目信息失败");
      })
      .catch(() => {
        if (active) setTasksError("网络错误，请稍后重试");
      })
      .finally(() => {
        if (active) setLoadingTasks(false);
      });
    return () => {
      active = false;
    };
  }, [subjectKey]);

  useEffect(() => {
    if (mainTab !== "practice" || practiceView !== "chapters") return;
    let active = true;
    const params = new URLSearchParams({
      subjectId: subjectKey,
      range: practiceRange,
    });
    fetch(`/api/student/self-practice/chapters?${params.toString()}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        if (json.ok) {
          setChaptersData(json.data);
        } else {
          toast.error(json.error?.message ?? "加载刷题章节失败");
        }
      })
      .catch(() => {
        if (active) toast.error("网络错误，无法加载章节");
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [mainTab, practiceView, subjectKey, practiceRange]);

  const startSession = useCallback(
    async (chapterKey: string) => {
      const epoch = ++sessionEpochRef.current;
      loadingMoreRef.current = false;
      setLoadingMoreQuestions(false);
      setSessionLoading(true);
      setSelectedChapter(chapterKey);
      try {
        const params = new URLSearchParams({
          subjectId: subjectKey,
          chapter: chapterKey,
          range: practiceRange,
          limit: "60",
        });
        const res = await fetch(`/api/student/self-practice/questions?${params.toString()}`);
        const json = await res.json();
        if (epoch !== sessionEpochRef.current) return;
        if (!res.ok || !json.ok) {
          toast.error(json.error?.message ?? "加载刷题题目失败");
          return;
        }
        const qs = json.data.questions as PracticeQuestion[];
        if (qs.length === 0) {
          toast.info("当前筛选条件下暂无符合的题目");
          return;
        }
        const total = typeof json.data.total === "number" ? json.data.total : qs.length;
        setSessionQuestions(qs);
        setSessionTotal(total);
        setHasMoreQuestions(Boolean(json.data.hasMore));
        setPracticeIdx(0);
        setDrafts({});
        setRevealed({});
        setPracticeView("session");
      } catch {
        if (epoch === sessionEpochRef.current) {
          toast.error("网络错误，无法开始刷题");
        }
      } finally {
        if (epoch === sessionEpochRef.current) {
          setSessionLoading(false);
        }
      }
    },
    [subjectKey, practiceRange],
  );

  const loadMoreQuestions = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreQuestions) return false;
    const lastQuestion = sessionQuestions[sessionQuestions.length - 1];
    if (!lastQuestion) return false;

    const epoch = sessionEpochRef.current;
    loadingMoreRef.current = true;
    setLoadingMoreQuestions(true);
    try {
      const params = new URLSearchParams({
        subjectId: subjectKey,
        chapter: selectedChapter,
        range: practiceRange,
        limit: "60",
        afterId: String(lastQuestion.id),
      });
      const res = await fetch(`/api/student/self-practice/questions?${params.toString()}`);
      const json = await res.json();
      if (epoch !== sessionEpochRef.current) return false;
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? "加载更多题目失败");
        return false;
      }
      const nextQs = (json.data.questions ?? []) as PracticeQuestion[];
      setSessionQuestions((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const uniqueNext = nextQs.filter((item) => !seen.has(item.id));
        return uniqueNext.length > 0 ? [...prev, ...uniqueNext] : prev;
      });
      setHasMoreQuestions(Boolean(json.data.hasMore) && nextQs.length > 0);
      return nextQs.length > 0;
    } catch {
      if (epoch === sessionEpochRef.current) {
        toast.error("网络错误，加载更多题目失败");
      }
      return false;
    } finally {
      loadingMoreRef.current = false;
      if (epoch === sessionEpochRef.current) {
        setLoadingMoreQuestions(false);
      }
    }
  }, [hasMoreQuestions, practiceRange, selectedChapter, sessionQuestions, subjectKey]);

  const filteredTodo = useMemo(() => {
    if (!subjectData) return [];
    const q = searchQuery.trim().toLowerCase();
    return subjectData.todo.filter((e) => {
      if (typeFilter === "exam" && e.type !== "EXAM") return false;
      if (typeFilter === "practice" && e.type !== "PRACTICE") return false;
      if (q && !e.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjectData, typeFilter, searchQuery]);

  const filteredHistory = useMemo(() => {
    if (!subjectData) return [];
    const q = searchQuery.trim().toLowerCase();
    return subjectData.history.filter((e) => {
      if (typeFilter === "exam" && e.type !== "EXAM") return false;
      if (typeFilter === "practice" && e.type !== "PRACTICE") return false;
      if (q && !e.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [subjectData, typeFilter, searchQuery]);

  const visibleHistory =
    historyExpanded || filteredHistory.length <= 5
      ? filteredHistory
      : filteredHistory.slice(0, 5);

  const currentQuestion = sessionQuestions[practiceIdx] ?? null;

  const handleSetDraft = (qId: number, val: string[]) => {
    setDrafts((prev) => ({ ...prev, [qId]: val }));
  };

  const handleSubmitPracticeAnswer = async (q: PracticeQuestion) => {
    const chosen = drafts[q.id];
    if (!hasValidChosen(q, chosen)) {
      toast.error("请先作答后再提交");
      return;
    }
    setSubmittingAnswer(true);
    const elapsedMs =
      activeAccumMsRef.current +
      (activeStartMsRef.current !== null ? Date.now() - activeStartMsRef.current : 0);
    const durationSec = Math.min(300, Math.max(0, Math.round(elapsedMs / 1000)));
    try {
      const res = await fetch("/api/student/self-practice/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, chosen, durationSec }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? "提交失败");
        return;
      }
      const resData = json.data as {
        isCorrect: boolean;
        answer: unknown;
        analysis: string | null;
        progress: PracticeQuestion["progress"];
      };
      setRevealed((prev) => ({
        ...prev,
        [q.id]: {
          isCorrect: resData.isCorrect,
          answer: resData.answer,
          analysis: resData.analysis,
        },
      }));
      setSessionQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id ? { ...item, progress: resData.progress } : item,
        ),
      );
    } catch {
      toast.error("网络错误，提交失败");
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleToggleFlag = async (q: PracticeQuestion) => {
    if (togglingFlag) return;
    const nextFlag = !q.progress.isFlagged;
    setTogglingFlag(true);
    setSessionQuestions((prev) =>
      prev.map((item) =>
        item.id === q.id
          ? { ...item, progress: { ...item.progress, isFlagged: nextFlag } }
          : item,
      ),
    );
    try {
      const res = await fetch("/api/student/self-practice/flag", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, isFlagged: nextFlag }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error?.message ?? "标记失败");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "标记失败");
      setSessionQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id
            ? { ...item, progress: { ...item.progress, isFlagged: !nextFlag } }
            : item,
        ),
      );
    } finally {
      setTogglingFlag(false);
    }
  };

  const inActiveSession =
    mainTab === "practice" && practiceView === "session" && currentQuestion !== null;
  const currentQuestionRevealed = Boolean(currentQuestion && revealed[currentQuestion.id]);
  const displayTotal = Math.max(sessionTotal, sessionQuestions.length);

  useEffect(() => {
    if (
      !inActiveSession ||
      !hasMoreQuestions ||
      loadingMoreQuestions ||
      practiceIdx < sessionQuestions.length - 10
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void loadMoreQuestions();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [
    inActiveSession,
    hasMoreQuestions,
    loadingMoreQuestions,
    practiceIdx,
    sessionQuestions.length,
    loadMoreQuestions,
  ]);

  useEffect(() => {
    activeAccumMsRef.current = 0;
    if (!inActiveSession || !currentQuestion || currentQuestionRevealed) {
      activeStartMsRef.current = null;
      return;
    }

    activeStartMsRef.current = document.hidden ? null : Date.now();
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (activeStartMsRef.current !== null) {
          activeAccumMsRef.current += Date.now() - activeStartMsRef.current;
          activeStartMsRef.current = null;
        }
      } else if (activeStartMsRef.current === null) {
        activeStartMsRef.current = Date.now();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [inActiveSession, currentQuestion, currentQuestionRevealed]);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[430px] flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-40 border-b px-4 py-3.5"
        style={{
          background: "rgba(241,243,254,0.9)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderColor: "rgba(193,198,215,0.28)",
        }}
      >
        <div className="flex items-center gap-2.5">
          <Link
            href="/student"
            prefetch={false}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-2xl bg-white/80 text-on-surface shadow-xs transition active:scale-95"
            aria-label="返回科目列表"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[18px] font-semibold text-on-surface">
              {subjectData?.subject.name ?? "科目详情"}
            </h1>
          </div>
          {subjectData && (
            <span
              className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
              style={{ background: subjectData.subject.color }}
            />
          )}
        </div>

        {/* Main Segmented Tab */}
        <div className="mt-3 flex gap-1 rounded-2xl bg-surface-container-highest/65 p-1">
          <button
            type="button"
            onClick={() => {
              setMainTab("tasks");
              setPracticeView("chapters");
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[13.5px] font-semibold transition"
            style={{
              background: mainTab === "tasks" ? "#fff" : "transparent",
              color: mainTab === "tasks" ? "#181c23" : "#575f66",
              boxShadow:
                mainTab === "tasks" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
            }}
          >
            <span>考试与练习</span>
            {subjectData && subjectData.todo.length > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10.5px] leading-none"
                style={{
                  background: "rgba(0,122,255,0.12)",
                  color: "#0058bc",
                }}
              >
                {subjectData.todo.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setChaptersLoading(true);
              setMainTab("practice");
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[13.5px] font-semibold transition"
            style={{
              background: mainTab === "practice" ? "#fff" : "transparent",
              color: mainTab === "practice" ? "#181c23" : "#575f66",
              boxShadow:
                mainTab === "practice" ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
            }}
          >
            <span>自主刷题训练</span>
            {subjectData && subjectData.practiceQuestionCount > 0 && (
              <span
                className="rounded-full px-1.5 py-0.5 text-[10.5px] leading-none"
                style={{
                  background: "rgba(52,199,89,0.12)",
                  color: "#18794e",
                }}
              >
                {subjectData.practiceQuestionCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Body */}
      <main
        className={`flex-1 px-4 pt-4 ${inActiveSession ? "pb-28" : "pb-32"}`}
      >
        {loadingTasks ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-3xl"
                style={{ background: "rgba(193,198,215,0.26)" }}
              />
            ))}
          </div>
        ) : tasksError || !subjectData ? (
          <div className="rounded-3xl bg-white/80 p-8 text-center text-[14px] text-secondary">
            {tasksError ?? "科目不存在"}
          </div>
        ) : mainTab === "tasks" ? (
          /* ── Tab 1: 考试与练习 ── */
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { key: "all", label: `全部 (${subjectData.counts.all})` },
                    { key: "exam", label: `考试 (${subjectData.counts.exam})` },
                    {
                      key: "practice",
                      label: `练习 (${subjectData.counts.practice})`,
                    },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setTypeFilter(chip.key)}
                    className="rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition"
                    style={{
                      background:
                        typeFilter === chip.key
                          ? "#007aff"
                          : "rgba(255,255,255,0.75)",
                      color: typeFilter === chip.key ? "#fff" : "#575f66",
                      border:
                        typeFilter === chip.key
                          ? "1px solid #007aff"
                          : "1px solid rgba(193,198,215,0.4)",
                    }}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索本科目考试或练习名称"
                className="w-full rounded-2xl border border-white/70 bg-white/80 px-4 py-2.5 text-[14px] text-on-surface outline-none placeholder:text-secondary/60 focus:border-primary"
              />
            </div>

            {/* 待完成 */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[14px] font-semibold text-on-surface">
                  待完成 ({filteredTodo.length})
                </h2>
              </div>
              {filteredTodo.length === 0 ? (
                <div
                  className="rounded-3xl py-8 text-center text-[13.5px] text-secondary"
                  style={{ background: "rgba(255,255,255,0.68)" }}
                >
                  {subjectData.todo.length === 0
                    ? "本科暂无待完成任务"
                    : "没有符合筛选条件的待完成任务"}
                </div>
              ) : (
                filteredTodo.map((exam) => (
                  <StudentExamCard key={exam.id} exam={exam} />
                ))
              )}
            </section>

            {/* 已完成 / 已截止 */}
            <section className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[14px] font-semibold text-on-surface">
                  已完成 / 已截止 ({filteredHistory.length})
                </h2>
              </div>
              {filteredHistory.length === 0 ? (
                <div
                  className="rounded-3xl py-8 text-center text-[13.5px] text-secondary"
                  style={{ background: "rgba(255,255,255,0.68)" }}
                >
                  暂无历史记录
                </div>
              ) : (
                <>
                  {visibleHistory.map((exam) => (
                    <StudentExamCard key={exam.id} exam={exam} />
                  ))}
                  {filteredHistory.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setHistoryExpanded((v) => !v)}
                      className="w-full rounded-2xl border border-white/80 bg-white/75 py-2.5 text-[13px] font-medium text-primary transition hover:bg-white"
                    >
                      {historyExpanded
                        ? "收起部分历史记录"
                        : `展开全部 ${filteredHistory.length} 条历史记录`}
                    </button>
                  )}
                </>
              )}
            </section>
          </div>
        ) : !subjectData.hasSelfPractice ? (
          <div
            className="mt-4 flex flex-col items-center justify-center gap-2 rounded-3xl p-10 text-center"
            style={{
              background: "rgba(255,255,255,0.75)",
              border: "1px solid rgba(255,255,255,0.65)",
            }}
          >
            <p className="text-[16px] font-semibold text-on-surface">
              暂未开放自主刷题
            </p>
            <p className="text-[13px] text-secondary">
              当任课教师为本科目开启「自主刷题」后，即可在此按章节自由练习并即时看解析。
            </p>
          </div>
        ) : practiceView === "chapters" ? (
          /* ── Tab 2A: 自主刷题章节概览 ── */
          <div className="flex flex-col gap-4">
            <div
              className="rounded-3xl p-4"
              style={{
                background: "rgba(255,255,255,0.82)",
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
                border: "1px solid rgba(255,255,255,0.7)",
                boxShadow: "0 2px 20px -2px rgba(0,90,200,0.07)",
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-on-surface">
                  整体掌握进度
                </span>
                <span className="text-[13px] tabular-nums text-primary font-semibold">
                  {chaptersData
                    ? `${chaptersData.masteredCount} / ${chaptersData.totalQuestions} (${
                        chaptersData.totalQuestions > 0
                          ? Math.round(
                              (chaptersData.masteredCount /
                                chaptersData.totalQuestions) *
                                100,
                            )
                          : 0
                      }%)`
                    : "加载中…"}
                </span>
              </div>

              <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${
                      chaptersData && chaptersData.totalQuestions > 0
                        ? Math.round(
                            (chaptersData.masteredCount /
                              chaptersData.totalQuestions) *
                              100,
                          )
                        : 0
                    }%`,
                    background: subjectData.subject.color,
                  }}
                />
              </div>

              {chaptersData && (
                <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-secondary">
                  <span className="rounded-full bg-surface-container px-2.5 py-0.5">
                    未做 {chaptersData.unseenCount}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5"
                    style={{
                      background: "rgba(255,59,48,0.08)",
                      color: "#c62828",
                    }}
                  >
                    曾做错 {chaptersData.wrongCount}
                  </span>
                  <span
                    className="rounded-full px-2.5 py-0.5"
                    style={{
                      background: "rgba(255,149,0,0.1)",
                      color: "#b35c00",
                    }}
                  >
                    已标记 {chaptersData.flaggedCount}
                  </span>
                </div>
              )}

              {/* 刷题范围分段选择 */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-secondary">
                    刷题范围
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="刷题范围"
                  className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-container/85 p-1"
                >
                  {(
                    [
                      {
                        key: "all",
                        label: "全部题目",
                        count: chaptersData?.totalQuestions,
                      },
                      {
                        key: "unseen",
                        label: "仅未做题",
                        count: chaptersData?.unseenCount,
                      },
                      {
                        key: "wrong",
                        label: "仅历史做错",
                        count: chaptersData?.wrongCount,
                      },
                    ] as const
                  ).map((item) => {
                    const active = practiceRange === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (practiceRange === item.key) return;
                          setChaptersLoading(true);
                          setPracticeRange(item.key);
                        }}
                        className="flex min-h-[44px] min-w-0 flex-col items-center justify-center rounded-xl px-1.5 py-1.5 text-center transition active:scale-[0.98]"
                        style={{
                          background: active ? "#ffffff" : "transparent",
                          color: active ? "#0058bc" : "#575f66",
                          boxShadow: active
                            ? "0 1px 4px rgba(0, 88, 188, 0.12)"
                            : "none",
                        }}
                      >
                        <span className="w-full truncate text-[12.5px] font-semibold leading-tight">
                          {item.label}
                        </span>
                        <span
                          className="mt-0.5 text-[11px] font-medium tabular-nums leading-tight"
                          style={{
                            color: active ? "#007aff" : "#717786",
                          }}
                        >
                          {item.count !== undefined ? `${item.count} 题` : "—"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={
                  sessionLoading ||
                  !chaptersData ||
                  chaptersData.matchedTotal === 0
                }
                onClick={() => startSession("all")}
                className="mt-4 w-full rounded-2xl py-3 text-[14px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-45"
                style={{
                  background: "linear-gradient(135deg, #007aff 0%, #0058bc 100%)",
                }}
              >
                {sessionLoading
                  ? "加载题目中…"
                  : chaptersData
                    ? `开始刷题（共 ${chaptersData.matchedTotal} 题）`
                    : "开始刷题"}
              </button>
            </div>

            {/* 章节列表 */}
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-semibold text-on-surface">
                按章节专练
              </h2>
              {chaptersData && (
                <span className="text-[12px] text-secondary">
                  {chaptersData.chapters.length} 个章节
                </span>
              )}
            </div>

            {chaptersLoading ? (
              <div className="flex flex-col gap-2.5">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-2xl"
                    style={{ background: "rgba(193,198,215,0.25)" }}
                  />
                ))}
              </div>
            ) : !chaptersData || chaptersData.chapters.length === 0 ? (
              <div className="rounded-3xl bg-white/75 p-8 text-center text-[13.5px] text-secondary">
                暂无可练章节题目
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {chaptersData.chapters.map((ch) => {
                  const pct =
                    ch.total > 0 ? Math.round((ch.mastered / ch.total) * 100) : 0;
                  return (
                    <button
                      key={ch.unitKey}
                      type="button"
                      disabled={sessionLoading || ch.matched === 0}
                      onClick={() => startSession(ch.unitKey)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition active:scale-[0.985] disabled:opacity-50"
                      style={{
                        background: "rgba(255,255,255,0.8)",
                        border: "1px solid rgba(255,255,255,0.7)",
                        boxShadow: "0 2px 14px -2px rgba(0,90,200,0.06)",
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-on-surface">
                          {ch.label}
                        </p>
                        <p className="mt-1 text-[12px] text-secondary">
                          共 {ch.total} 题 · 已掌握 {ch.mastered} ({pct}%)
                          {ch.wrong > 0 && ` · 错题 ${ch.wrong}`}
                        </p>
                      </div>
                      <span
                        className="flex-shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold"
                        style={{
                          background:
                            ch.matched > 0
                              ? "rgba(0,122,255,0.1)"
                              : "rgba(107,114,128,0.1)",
                          color: ch.matched > 0 ? "#0058bc" : "#6b7280",
                        }}
                      >
                        {ch.matched} 题
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ── Tab 2B: 自主刷题实时会话 ── */
          currentQuestion && (
            <div className="flex flex-col gap-3">
              {/* 会话控制条：返回章节 + 切换章节 + 进度 */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPracticeView("chapters")}
                  className="min-h-[40px] flex-shrink-0 rounded-xl bg-white/85 px-3 py-1.5 text-[12.5px] font-semibold text-on-surface shadow-xs transition active:scale-95"
                >
                  ← 章节
                </button>
                <select
                  value={selectedChapter}
                  onChange={(e) => startSession(e.target.value)}
                  aria-label="切换章节"
                  className="min-h-[40px] min-w-0 flex-1 truncate rounded-xl border border-white/80 bg-white/85 px-2.5 py-1.5 text-[12.5px] font-medium text-on-surface outline-none"
                >
                  <option value="all">全部章节</option>
                  {chaptersData?.chapters.map((ch) => (
                    <option key={ch.unitKey} value={ch.unitKey}>
                      {ch.label}（{ch.matched}）
                    </option>
                  ))}
                </select>
                <span className="flex-shrink-0 text-[12.5px] font-semibold tabular-nums text-primary">
                  {practiceIdx + 1} / {displayTotal}
                </span>
              </div>

              {/* 进度条 */}
              <div className="h-1 overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{
                    width: `${((practiceIdx + 1) / displayTotal) * 100}%`,
                  }}
                />
              </div>

              {/* 题卡 */}
              <PracticeQuestionCard
                q={currentQuestion}
                chosen={drafts[currentQuestion.id]}
                revealed={revealed[currentQuestion.id]}
                submitting={submittingAnswer}
                togglingFlag={togglingFlag}
                isLast={!hasMoreQuestions && practiceIdx === sessionQuestions.length - 1}
                onChangeChosen={(val) => handleSetDraft(currentQuestion.id, val)}
                onSubmit={() => handleSubmitPracticeAnswer(currentQuestion)}
                onToggleFlag={() => handleToggleFlag(currentQuestion)}
                onRetry={() => {
                  setRevealed((prev) => {
                    const next = { ...prev };
                    delete next[currentQuestion.id];
                    return next;
                  });
                }}
                onFinish={() => setPracticeView("chapters")}
              />
            </div>
          )
        )}
      </main>

      {/* 棋盘题卡弹窗 */}
      {showGrid && inActiveSession && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-4 sm:items-center"
          onClick={() => setShowGrid(false)}
        >
          <div
            className="w-full max-w-[400px] rounded-3xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-on-surface">
                题卡（{practiceIdx + 1} / {displayTotal}）
              </h3>
              <button
                type="button"
                onClick={() => setShowGrid(false)}
                className="rounded-xl px-2.5 py-1 text-[13px] font-medium text-secondary hover:bg-black/5"
              >
                关闭
              </button>
            </div>
            <div className="grid max-h-[55vh] grid-cols-6 gap-2 overflow-y-auto py-1">
              {sessionQuestions.map((item, i) => {
                const rev = revealed[item.id];
                const lastRes =
                  rev !== undefined ? rev.isCorrect : item.progress.lastResult;
                const isCur = i === practiceIdx;
                let bg = "#f3f5fa";
                let color = "#414755";
                if (lastRes === true) {
                  bg = "rgba(52,199,89,0.16)";
                  color = "#18794e";
                } else if (lastRes === false) {
                  bg = "rgba(255,59,48,0.14)";
                  color = "#c62828";
                }
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setPracticeIdx(i);
                      setShowGrid(false);
                    }}
                    className="relative flex h-10 items-center justify-center rounded-xl text-[13px] font-semibold transition active:scale-95"
                    style={{
                      background: bg,
                      color,
                      boxShadow: isCur ? "0 0 0 2px #007aff" : "none",
                    }}
                  >
                    {i + 1}
                    {item.progress.isFlagged && (
                      <span
                        className="absolute right-1 top-1 h-2 w-2 rounded-full"
                        style={{ background: "#ff9500" }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-3 text-[11.5px] text-secondary">
              <span className="flex items-center gap-1">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#34c759]/30" />
                已掌握
              </span>
              <span className="flex items-center gap-1">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#ff3b30]/25" />
                曾做错
              </span>
              <span className="flex items-center gap-1">
                <i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#f3f5fa]" />
                未作答
              </span>
              <span className="flex items-center gap-1">
                <i className="inline-block h-2 w-2 rounded-full bg-[#ff9500]" />
                已标记
              </span>
            </div>
            {hasMoreQuestions && (
              <button
                type="button"
                disabled={loadingMoreQuestions}
                onClick={() => void loadMoreQuestions()}
                className="mt-3 w-full rounded-2xl bg-primary/10 py-2 text-[12.5px] font-semibold text-primary transition hover:bg-primary/15 disabled:opacity-50"
              >
                {loadingMoreQuestions
                  ? "正在加载更多题目…"
                  : `加载更多题目（已加载 ${sessionQuestions.length} / ${displayTotal}）`}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 底部导航：会话内展示刷题操作栏，其余展示 StudentTabBar */}
      {inActiveSession ? (
        <nav
          className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-32px)] max-w-[398px] -translate-x-1/2 items-center justify-between gap-2 rounded-3xl px-3 py-2.5"
          style={{
            background: "rgba(255,255,255,0.88)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            boxShadow:
              "0 8px 32px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.7)",
          }}
        >
          <button
            type="button"
            disabled={practiceIdx === 0}
            onClick={() => setPracticeIdx((i) => Math.max(0, i - 1))}
            className="min-h-[44px] rounded-2xl px-4 py-2 text-[13.5px] font-semibold text-on-surface transition hover:bg-black/5 disabled:opacity-35"
          >
            上一题
          </button>

          <button
            type="button"
            onClick={() => setShowGrid(true)}
            className="min-h-[44px] rounded-2xl bg-primary/10 px-4 py-2 text-[13.5px] font-semibold text-primary transition active:scale-95"
          >
            题卡 {practiceIdx + 1}/{displayTotal}
          </button>

          <button
            type="button"
            disabled={
              loadingMoreQuestions ||
              (practiceIdx >= sessionQuestions.length - 1 && !hasMoreQuestions)
            }
            onClick={() => {
              if (practiceIdx < sessionQuestions.length - 1) {
                setPracticeIdx((i) => i + 1);
              } else if (hasMoreQuestions) {
                void loadMoreQuestions().then((loaded) => {
                  if (loaded) {
                    setPracticeIdx((i) => i + 1);
                  }
                });
              }
            }}
            className="min-h-[44px] rounded-2xl px-4 py-2 text-[13.5px] font-semibold text-on-surface transition hover:bg-black/5 disabled:opacity-35"
          >
            {loadingMoreQuestions && practiceIdx >= sessionQuestions.length - 1
              ? "加载中…"
              : "下一题"}
          </button>
        </nav>
      ) : (
        <StudentTabBar />
      )}
    </div>
  );
}

function PracticeQuestionCard({
  q,
  chosen,
  revealed,
  submitting,
  togglingFlag,
  isLast,
  onChangeChosen,
  onSubmit,
  onToggleFlag,
  onRetry,
  onFinish,
}: {
  q: PracticeQuestion;
  chosen: string[] | undefined;
  revealed: RevealedResult | undefined;
  submitting: boolean;
  togglingFlag: boolean;
  isLast: boolean;
  onChangeChosen: (val: string[]) => void;
  onSubmit: () => void;
  onToggleFlag: () => void;
  onRetry: () => void;
  onFinish: () => void;
}) {
  const isLocked = Boolean(revealed);
  const canSubmit = hasValidChosen(q, chosen) && !submitting;

  return (
    <article
      className="rounded-3xl p-5"
      style={{
        background: "rgba(255,255,255,0.85)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "1px solid rgba(255,255,255,0.7)",
        boxShadow: "0 2px 20px -2px rgba(0,90,200,0.07)",
      }}
    >
      {/* 头部标签与标记按钮 */}
      <div className="mb-3.5 flex flex-wrap items-center gap-1.5">
        <span
          className="flex-shrink-0 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
          style={{ background: "rgba(0,122,255,0.1)", color: "#0058bc" }}
        >
          {TYPE_LABEL[q.type]}
        </span>
        {q.unit && (
          <span className="max-w-full truncate rounded-full bg-surface-container px-2.5 py-0.5 text-[11.5px] text-secondary">
            {q.unit}
          </span>
        )}
        {q.knowledgePoint && (
          <span className="max-w-full truncate rounded-full bg-surface-container px-2.5 py-0.5 text-[11.5px] text-secondary">
            {q.knowledgePoint}
          </span>
        )}
        {!revealed && q.progress.lastResult === true && (
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={{ background: "rgba(52,199,89,0.12)", color: "#18794e" }}
          >
            已掌握
          </span>
        )}
        {!revealed && q.progress.lastResult === false && (
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-medium"
            style={{ background: "rgba(255,59,48,0.1)", color: "#c62828" }}
          >
            曾做错
          </span>
        )}

        <button
          type="button"
          disabled={togglingFlag}
          onClick={onToggleFlag}
          className="ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-95"
          style={{
            background: q.progress.isFlagged
              ? "rgba(255,149,0,0.14)"
              : "rgba(113,119,134,0.09)",
            color: q.progress.isFlagged ? "#b35c00" : "#575f66",
          }}
        >
          <span>{q.progress.isFlagged ? "★ 已标记" : "☆ 标记"}</span>
        </button>
      </div>

      {/* 题干与作答区 */}
      {q.type === "FILL_BLANK" ? (
        <FillBlankPracticeBody
          q={q}
          chosen={chosen}
          disabled={isLocked}
          onChange={onChangeChosen}
        />
      ) : (
        <>
          <p className="mb-4 break-words whitespace-pre-wrap text-[16px] leading-relaxed text-on-surface">
            {q.stem}
          </p>

          {q.type === "TRUE_FALSE" ? (
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: "T", label: "正确", mark: "✓", color: "#34c759" },
                  { key: "F", label: "错误", mark: "✗", color: "#ff3b30" },
                ] as const
              ).map((opt) => {
                const active = chosen?.[0] === opt.key;
                const correctArr = Array.isArray(revealed?.answer)
                  ? (revealed.answer as string[])
                  : [];
                const isCorrectOpt = revealed && correctArr.includes(opt.key);
                const isWrongPick = revealed && active && !isCorrectOpt;

                let borderColor = active ? opt.color : "rgba(193,198,215,0.45)";
                let bg = active ? `${opt.color}12` : "rgba(255,255,255,0.7)";
                if (isCorrectOpt) {
                  borderColor = "#34c759";
                  bg = "rgba(52,199,89,0.12)";
                } else if (isWrongPick) {
                  borderColor = "#ff3b30";
                  bg = "rgba(255,59,48,0.1)";
                }

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isLocked}
                    onClick={() => onChangeChosen([opt.key])}
                    className="flex flex-col items-center gap-1.5 rounded-2xl py-4 transition active:scale-[0.98]"
                    style={{ background: bg, border: `1.5px solid ${borderColor}` }}
                  >
                    <span className="text-2xl font-bold" style={{ color: opt.color }}>
                      {opt.mark}
                    </span>
                    <span className="text-[14px] font-semibold text-on-surface">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {q.type === "MULTIPLE_CHOICE" && (
                <p className="text-[12px] font-medium text-secondary">可多选</p>
              )}
              {(q.options ?? []).map((opt) => {
                const selSet = new Set(chosen ?? []);
                const active = selSet.has(opt.key);
                const correctArr = Array.isArray(revealed?.answer)
                  ? (revealed.answer as string[])
                  : [];
                const isCorrectOpt = revealed && correctArr.includes(opt.key);
                const isWrongPick = revealed && active && !isCorrectOpt;

                let borderColor = active ? "#007aff" : "rgba(193,198,215,0.45)";
                let bg = active ? "rgba(0,122,255,0.06)" : "rgba(255,255,255,0.7)";
                if (isCorrectOpt) {
                  borderColor = "#34c759";
                  bg = "rgba(52,199,89,0.1)";
                } else if (isWrongPick) {
                  borderColor = "#ff3b30";
                  bg = "rgba(255,59,48,0.08)";
                }

                const toggleOpt = () => {
                  if (q.type === "SINGLE_CHOICE") {
                    onChangeChosen([opt.key]);
                    return;
                  }
                  const next = new Set(selSet);
                  if (next.has(opt.key)) next.delete(opt.key);
                  else next.add(opt.key);
                  onChangeChosen([...next]);
                };

                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isLocked}
                    onClick={toggleOpt}
                    className="flex items-start gap-3 rounded-2xl p-3.5 text-left transition active:scale-[0.985]"
                    style={{ background: bg, border: `1.5px solid ${borderColor}` }}
                  >
                    <span
                      className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center text-[12px] font-bold"
                      style={{
                        borderRadius: q.type === "MULTIPLE_CHOICE" ? "7px" : "9999px",
                        background: isCorrectOpt
                          ? "#34c759"
                          : isWrongPick
                            ? "#ff3b30"
                            : active
                              ? "#007aff"
                              : "rgba(113,119,134,0.12)",
                        color:
                          isCorrectOpt || isWrongPick || active
                            ? "#fff"
                            : "#575f66",
                      }}
                    >
                      {q.type === "MULTIPLE_CHOICE" && active ? "✓" : opt.key}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[14.5px] leading-relaxed text-on-surface">
                      {opt.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* 判分反馈 + 解析 */}
      {revealed && (
        <div
          className="mt-4 rounded-2xl p-3.5 text-[13.5px] leading-relaxed"
          style={{
            background: revealed.isCorrect
              ? "rgba(52,199,89,0.12)"
              : "rgba(255,59,48,0.1)",
            color: revealed.isCorrect ? "#18794e" : "#c62828",
          }}
        >
          <p className="font-semibold">
            {revealed.isCorrect
              ? "✓ 回答正确，已记录掌握"
              : `✗ 回答错误 · 正确答案：${formatRevealedAnswer(q.type, revealed.answer)}`}
          </p>
          <p className="mt-1.5 text-on-surface-variant">
            解析：{revealed.analysis || "暂无解析"}
          </p>
        </div>
      )}

      {/* 操作按钮 */}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {!revealed ? (
          <button
            type="button"
            disabled={!canSubmit}
            onClick={onSubmit}
            className="min-h-[40px] rounded-2xl px-4 py-2 text-[13.5px] font-semibold text-white transition active:scale-95 disabled:opacity-45"
            style={{
              background: "linear-gradient(135deg, #007aff 0%, #0058bc 100%)",
            }}
          >
            {submitting ? "判分中…" : "提交本题并看解析"}
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[36px] rounded-xl px-3 py-1.5 text-[12.5px] font-medium text-primary hover:bg-primary/5"
            >
              再练一次
            </button>
            {isLast && (
              <button
                type="button"
                onClick={onFinish}
                className="min-h-[40px] rounded-2xl px-4 py-2 text-[13.5px] font-semibold text-white transition active:scale-95"
                style={{
                  background: "linear-gradient(135deg, #007aff 0%, #0058bc 100%)",
                }}
              >
                完成本组 · 返回章节
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function FillBlankPracticeBody({
  q,
  chosen,
  disabled,
  onChange,
}: {
  q: PracticeQuestion;
  chosen: string[] | undefined;
  disabled: boolean;
  onChange: (val: string[]) => void;
}) {
  const parts = q.stem.split(BLANK_RE);
  const inlineCount = parts.length - 1;
  const count = getBlankCount(q);
  const vals = chosen ?? Array<string>(count).fill("");

  const updateAt = (index: number, value: string) => {
    const next = [...vals];
    while (next.length < count) next.push("");
    next[index] = value;
    onChange(next);
  };

  if (inlineCount === 0) {
    return (
      <div className="mb-2 flex flex-col gap-3">
        <p className="break-words whitespace-pre-wrap text-[16px] leading-relaxed text-on-surface">
          {q.stem}
        </p>
        <div className="flex flex-col gap-2">
          {Array.from({ length: count }).map((_, i) => (
            <input
              key={i}
              type="text"
              disabled={disabled}
              value={vals[i] ?? ""}
              onChange={(e) => updateAt(i, e.target.value)}
              placeholder={`填写第 ${i + 1} 空答案`}
              className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2.5 text-[14.5px] text-on-surface outline-none focus:border-primary disabled:opacity-70"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-2 break-words text-[16px] leading-[2.1] text-on-surface">
      {parts.map((part, i) => (
        <Fragment key={i}>
          <span>{part}</span>
          {i < inlineCount && (
            <input
              type="text"
              disabled={disabled}
              value={vals[i] ?? ""}
              onChange={(e) => updateAt(i, e.target.value)}
              placeholder={`空${i + 1}`}
              className="mx-1 inline-block w-28 max-w-full border-b-2 border-primary/60 bg-primary/5 px-2 py-0.5 text-center text-[14.5px] font-medium text-on-surface outline-none focus:border-primary disabled:opacity-70"
            />
          )}
        </Fragment>
      ))}
    </div>
  );
}
