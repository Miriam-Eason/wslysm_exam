"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { StudentTabBar } from "@/components/student/student-tab-bar";

// ─── Types ────────────────────────────────────────────────────────────────────

interface WrongQuestionItem {
  wrongQuestionId: number;
  lastResult: boolean | null;
}

interface ExamGroup {
  examId: number;
  examName: string;
  subjectId: number | null;
  subjectKey: string;
  subjectName: string;
  subjectColor: string;
  questions: WrongQuestionItem[];
}

interface SubjectOption {
  key: string;
  name: string;
  color: string;
  count: number;
}

type StatusFilter = "all" | "pending" | "mastered";

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function WrongQuestionsPage() {
  const [groups, setGroups] = useState<ExamGroup[]>([]);
  const [subjectOptions, setSubjectOptions] = useState<SubjectOption[]>([]);
  const [selectedSubject, setSelectedSubject] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedSubject !== "all") params.set("subjectId", selectedSubject);
    if (statusFilter !== "all") params.set("status", statusFilter);
    const qs = params.toString();

    fetch(`/api/student/wrong-questions${qs ? `?${qs}` : ""}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        if (!json.ok) {
          setError(json.error?.message ?? "加载失败");
          return;
        }
        const list = json.data as ExamGroup[];
        setGroups(list);

        if (selectedSubject === "all" && statusFilter === "all") {
          const map = new Map<string, SubjectOption>();
          for (const g of list) {
            const cur = map.get(g.subjectKey);
            if (cur) {
              cur.count += g.questions.length;
            } else {
              map.set(g.subjectKey, {
                key: g.subjectKey,
                name: g.subjectName,
                color: g.subjectColor,
                count: g.questions.length,
              });
            }
          }
          setSubjectOptions(
            Array.from(map.values()).sort((a, b) => b.count - a.count),
          );
        }
      })
      .catch(() => {
        if (active) setError("网络错误，请重试");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSubject, statusFilter]);

  const totalWrong = groups.reduce((s, g) => s + g.questions.length, 0);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-[430px] flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-40"
        style={{
          background: "rgba(241,243,254,0.92)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          borderBottom: "1px solid rgba(193,198,215,0.22)",
        }}
      >
        <div className="flex h-14 items-center px-5">
          <h1 className="text-[20px] font-semibold text-on-surface">错题本</h1>
          {!loading && totalWrong > 0 && (
            <span
              className="ml-2 inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-semibold"
              style={{ background: "rgba(255,59,48,0.1)", color: "#ff3b30" }}
            >
              {totalWrong} 道
            </span>
          )}
        </div>

        {/* 筛选栏：掌握状态 + 科目切片 */}
        {(subjectOptions.length > 0 || !loading) && (
          <div className="flex flex-col gap-2 px-4 pb-3">
            {/* 掌握状态筛选 */}
            <div className="flex gap-1 rounded-2xl bg-surface-container-highest/65 p-1">
              {(
                [
                  { key: "all", label: "全部" },
                  { key: "pending", label: "待订正" },
                  { key: "mastered", label: "已掌握" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setStatusFilter(tab.key);
                  }}
                  className="flex-1 rounded-xl py-1.5 text-[12.5px] font-semibold transition"
                  style={{
                    background: statusFilter === tab.key ? "#fff" : "transparent",
                    color: statusFilter === tab.key ? "#181c23" : "#575f66",
                    boxShadow:
                      statusFilter === tab.key
                        ? "0 1px 4px rgba(0,0,0,0.08)"
                        : "none",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 科目胶囊筛选 */}
            {subjectOptions.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setSelectedSubject("all");
                  }}
                  className="flex-shrink-0 rounded-full px-3 py-1 text-[12px] font-medium transition"
                  style={{
                    background:
                      selectedSubject === "all"
                        ? "#007aff"
                        : "rgba(255,255,255,0.78)",
                    color: selectedSubject === "all" ? "#fff" : "#575f66",
                    border:
                      selectedSubject === "all"
                        ? "1px solid #007aff"
                        : "1px solid rgba(193,198,215,0.4)",
                  }}
                >
                  全部科目
                </button>
                {subjectOptions.map((sub) => {
                  const active = selectedSubject === sub.key;
                  return (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => {
                        setLoading(true);
                        setSelectedSubject(sub.key);
                      }}
                      className="flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition"
                      style={{
                        background: active
                          ? sub.color
                          : "rgba(255,255,255,0.78)",
                        color: active ? "#fff" : "#575f66",
                        border: active
                          ? `1px solid ${sub.color}`
                          : "1px solid rgba(193,198,215,0.4)",
                      }}
                    >
                      <span>{sub.name}</span>
                      <span className="opacity-80">{sub.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Content */}
      <main className="flex-1 px-4 pb-32 pt-4">
        {loading ? (
          <LoadingSkeleton />
        ) : error ? (
          <ErrorState message={error} />
        ) : totalWrong === 0 ? (
          <EmptyState
            filtered={selectedSubject !== "all" || statusFilter !== "all"}
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((group) => (
              <ExamGroupCard
                key={group.examId}
                group={group}
                onClick={() => router.push(`/student/wrong/${group.examId}`)}
              />
            ))}
          </div>
        )}
      </main>

      <StudentTabBar />
    </div>
  );
}

// ─── Exam Group Card ──────────────────────────────────────────────────────────

function ExamGroupCard({
  group,
  onClick,
}: {
  group: ExamGroup;
  onClick: () => void;
}) {
  const masteredCount = group.questions.filter(
    (q) => q.lastResult === true,
  ).length;

  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-4 overflow-hidden rounded-3xl px-5 py-4 text-left transition-all duration-200 active:scale-[0.98]"
      style={{
        background: "rgba(255,255,255,0.78)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        border: "1px solid rgba(255,255,255,0.65)",
        boxShadow: "0 2px 20px -2px rgba(0,90,200,0.07)",
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-1.5">
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium"
            style={{
              background: `${group.subjectColor}16`,
              color: group.subjectColor,
            }}
          >
            {group.subjectName}
          </span>
        </div>
        <p className="truncate text-[16px] font-semibold text-on-surface">
          {group.examName}
        </p>
        <p className="mt-0.5 text-[12px] text-secondary">
          {group.questions.length} 道错题
          {masteredCount > 0 && (
            <span className="ml-1.5" style={{ color: "#34c759" }}>
              · 已掌握 {masteredCount}
            </span>
          )}
        </p>
      </div>
      {/* Right-pointing chevron */}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#c1c6d7"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="flex-shrink-0"
      >
        <polyline points="9 18 15 12 9 6" />
      </svg>
    </button>
  );
}

// ─── Loading / Empty / Error ──────────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      {[80, 72, 80].map((h, i) => (
        <div
          key={i}
          className="animate-pulse rounded-3xl"
          style={{ height: h, background: "rgba(193,198,215,0.25)" }}
        />
      ))}
    </div>
  );
}

function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 pt-24 text-center">
      <div
        className="flex h-20 w-20 items-center justify-center rounded-[28px] text-4xl"
        style={{ background: "rgba(52,199,89,0.1)" }}
      >
        🎉
      </div>
      <div>
        <p className="text-[20px] font-semibold text-on-surface">
          {filtered ? "当前筛选下暂无错题" : "太棒了！"}
        </p>
        <p className="mt-1.5 text-[14px] text-secondary">
          {filtered ? "试试切换科目或全部状态" : "暂无错题，继续保持！"}
        </p>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 pt-24 text-center">
      <div
        className="flex h-16 w-16 items-center justify-center rounded-3xl text-3xl"
        style={{ background: "rgba(255,59,48,0.1)" }}
      >
        ⚠️
      </div>
      <p className="text-[15px] text-secondary">{message}</p>
    </div>
  );
}
