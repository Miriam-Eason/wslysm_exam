"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { StudentTabBar } from "@/components/student/student-tab-bar";
import { StudentExamCard, type StudentExamItem } from "@/components/student/exam-card";

interface SubjectSummary {
  key: string;
  subjectId: number | null;
  name: string;
  color: string;
  pendingCount: number;
  urgentCount: number;
  completedCount: number;
  expiredMissedCount: number;
  totalTaskCount: number;
  practiceBankCount: number;
  practiceQuestionCount: number;
  masteredQuestionCount: number;
  nextDeadline: string | null;
  nextTaskName: string | null;
}

interface UrgentTask {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  deadline: string;
  hoursLeft: number;
  status: "NOT_STARTED" | "IN_PROGRESS";
}

interface HomePayload {
  subjects: SubjectSummary[];
  urgentTasks: UrgentTask[];
  allTasks: StudentExamItem[];
  summary: {
    pendingTotal: number;
    urgentTotal: number;
    subjectTotal: number;
    practiceQuestionTotal: number;
  };
}

export function StudentHomeClient({ studentName }: { studentName: string }) {
  const [data, setData] = useState<HomePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [homeView, setHomeView] = useState<"subjects" | "all">("subjects");
  const [typeFilter, setTypeFilter] = useState<"all" | "exam" | "practice">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllLimit, setShowAllLimit] = useState(10);

  useEffect(() => {
    fetch("/api/student/subjects")
      .then((r) => r.json())
      .then((json) => {
        if (json.ok) setData(json.data);
        else setError(json.error?.message ?? "加载失败");
      })
      .catch(() => setError("网络错误，请稍后重试"))
      .finally(() => setLoading(false));
  }, []);

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.allTasks.filter((t) => {
      if (typeFilter === "exam" && t.type !== "EXAM") return false;
      if (typeFilter === "practice" && t.type !== "PRACTICE") return false;
      if (q && !`${t.name} ${t.subjectName}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, typeFilter, searchQuery]);

  const shownTasks = filteredTasks.slice(0, showAllLimit);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[430px] flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-40 border-b px-5 py-4"
        style={{
          background: "rgba(241,243,254,0.88)",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          borderColor: "rgba(193,198,215,0.28)",
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-primary opacity-75">
              学生端
            </p>
            <h1 className="mt-0.5 truncate text-[21px] font-semibold leading-7 text-on-surface">
              你好，{studentName}
            </h1>
          </div>

          {/* 视角切换：按科目 / 全部 */}
          <div className="flex flex-shrink-0 rounded-2xl bg-surface-container-highest/65 p-1">
            {(
              [
                { key: "subjects", label: "按科目" },
                { key: "all", label: "全部" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setHomeView(tab.key);
                  setShowAllLimit(10);
                }}
                className="rounded-xl px-3 py-1.5 text-[13px] font-medium transition-all"
                style={{
                  background: homeView === tab.key ? "#fff" : "transparent",
                  color: homeView === tab.key ? "#181c23" : "#575f66",
                  boxShadow:
                    homeView === tab.key
                      ? "0 1px 4px rgba(0,0,0,0.08)"
                      : "none",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 pb-32 pt-4">
        {loading ? (
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-3xl"
                style={{ background: "rgba(193,198,215,0.26)" }}
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-3xl bg-white/80 p-8 text-center text-[14px] text-secondary">
            {error}
          </div>
        ) : !data ? null : homeView === "subjects" ? (
          <div className="flex flex-col gap-4">
            {/* 48 小时即将截止提醒 */}
            {data.urgentTasks.length > 0 && (
              <section
                className="rounded-3xl p-4"
                style={{
                  background: "rgba(255,248,242,0.88)",
                  border: "1px solid rgba(255,149,0,0.28)",
                  boxShadow: "0 4px 20px -4px rgba(255,149,0,0.12)",
                }}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#b35c00]">
                    即将截止（{data.urgentTasks.length} 项待完成）
                  </span>
                  <span className="text-[11px] font-medium text-[#b35c00]/80">
                    48 小时内
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {data.urgentTasks.map((t) => (
                    <Link
                      key={t.id}
                      href={`/student/exams/${t.id}`}
                      prefetch={false}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-white/85 px-3.5 py-2.5 transition active:scale-[0.98]"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-on-surface">
                          {t.name}
                        </p>
                        <p className="mt-0.5 text-[12px] text-secondary">
                          {t.subjectName} · 约 {t.hoursLeft} 小时后截止
                        </p>
                      </div>
                      <span
                        className="flex-shrink-0 rounded-xl px-2.5 py-1 text-[12px] font-semibold"
                        style={{
                          background: "rgba(0,122,255,0.12)",
                          color: "#0058bc",
                        }}
                      >
                        {t.status === "IN_PROGRESS" ? "继续" : "作答"}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* 我的学习科目 */}
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-semibold text-on-surface">
                我的学习科目
              </h2>
              <span className="text-[12px] text-secondary">
                {data.summary.subjectTotal} 门科目 · {data.allTasks.length} 项任务
              </span>
            </div>

            {data.subjects.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center gap-2 rounded-3xl py-16 text-center text-secondary"
                style={{
                  background: "rgba(255,255,255,0.72)",
                  border: "1px solid rgba(255,255,255,0.65)",
                }}
              >
                <p className="text-[15px] font-medium text-on-surface">
                  暂无学习科目或考试任务
                </p>
                <p className="text-[13px] text-secondary">
                  任课教师发布测验或开放自主刷题后将显示在这里
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {data.subjects.map((sub) => {
                  const pct =
                    sub.practiceQuestionCount > 0
                      ? Math.round(
                          (sub.masteredQuestionCount /
                            sub.practiceQuestionCount) *
                            100,
                        )
                      : 0;
                  return (
                    <Link
                      key={sub.key}
                      href={`/student/subjects/${encodeURIComponent(sub.key)}`}
                      prefetch={false}
                      className="block rounded-3xl p-4 transition-all duration-150 active:scale-[0.985]"
                      style={{
                        background: "rgba(255,255,255,0.8)",
                        backdropFilter: "blur(20px)",
                        WebkitBackdropFilter: "blur(20px)",
                        border: "1px solid rgba(255,255,255,0.7)",
                        boxShadow: "0 2px 20px -2px rgba(0,90,200,0.07)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl text-[17px] font-bold"
                            style={{
                              background: `${sub.color}18`,
                              color: sub.color,
                            }}
                          >
                            {sub.name.slice(0, 1)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="truncate text-[16px] font-semibold text-on-surface">
                              {sub.name}
                            </h3>
                            <p className="mt-0.5 text-[12px] text-secondary">
                              共 {sub.totalTaskCount} 项（待完成{" "}
                              {sub.pendingCount} · 已完成 {sub.completedCount}）
                            </p>
                          </div>
                        </div>

                        <span
                          className="flex-shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold"
                          style={{
                            background:
                              sub.pendingCount > 0
                                ? "rgba(0,122,255,0.12)"
                                : "rgba(52,199,89,0.12)",
                            color:
                              sub.pendingCount > 0 ? "#0058bc" : "#18794e",
                          }}
                        >
                          {sub.pendingCount > 0
                            ? `${sub.pendingCount} 项待办`
                            : "已清零"}
                        </span>
                      </div>

                      {sub.practiceQuestionCount > 0 ? (
                        <div className="mt-3.5 border-t border-black/5 pt-3">
                          <div className="mb-1.5 flex items-center justify-between text-[12px]">
                            <span className="text-secondary">
                              自主刷题掌握（开放 {sub.practiceBankCount} 个题库）
                            </span>
                            <span className="tabular-nums text-on-surface">
                              <strong>{sub.masteredQuestionCount}</strong> /{" "}
                              {sub.practiceQuestionCount} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-container">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                background: sub.color,
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        <p className="mt-3 border-t border-black/5 pt-2.5 text-[12px] text-secondary">
                          点击查看本科考试与练习任务
                        </p>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* 全部任务清单视角 */
          <div className="flex flex-col gap-3">
            <div className="flex gap-1.5">
              {(
                [
                  { key: "all", label: `全部 (${data.allTasks.length})` },
                  {
                    key: "exam",
                    label: `考试 (${data.allTasks.filter((t) => t.type === "EXAM").length})`,
                  },
                  {
                    key: "practice",
                    label: `练习 (${data.allTasks.filter((t) => t.type === "PRACTICE").length})`,
                  },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    setTypeFilter(chip.key);
                    setShowAllLimit(10);
                  }}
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

            <div className="relative">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowAllLimit(10);
                }}
                placeholder={`检索 ${data.allTasks.length} 场考试/练习或科目名称`}
                className="w-full rounded-2xl border border-white/70 bg-white/80 px-4 py-2.5 text-[14px] text-on-surface outline-none placeholder:text-secondary/60 focus:border-primary"
              />
            </div>

            {shownTasks.length === 0 ? (
              <div
                className="rounded-3xl py-12 text-center text-[14px] text-secondary"
                style={{ background: "rgba(255,255,255,0.72)" }}
              >
                暂无匹配的任务
              </div>
            ) : (
              <>
                {shownTasks.map((exam) => (
                  <StudentExamCard key={exam.id} exam={exam} showSubject />
                ))}
                {filteredTasks.length > shownTasks.length && (
                  <button
                    type="button"
                    onClick={() => setShowAllLimit((n) => n + 15)}
                    className="w-full rounded-2xl border border-white/80 bg-white/75 py-3 text-[13px] font-medium text-primary transition hover:bg-white"
                  >
                    展开剩余 {filteredTasks.length - shownTasks.length} 条记录（共{" "}
                    {filteredTasks.length} 项）
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <StudentTabBar />
    </div>
  );
}
