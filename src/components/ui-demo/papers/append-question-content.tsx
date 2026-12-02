"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { SearchField } from "@/components/arc/search-field/search-field";
import { Select } from "@/components/arc/select/select";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import type { PaperBankOption } from "./types";
import styles from "./append-question-content.module.css";

export type BankQuestionCandidate = {
  id: number;
  type: QType;
  stem: string;
  unit: string | null;
  knowledgePoint: string | null;
  analysis: string | null;
};

export function AppendQuestionContent({
  banks,
  existingSourceIds,
  onAppend,
}: {
  banks: PaperBankOption[];
  existingSourceIds: Set<number>;
  onAppend: (candidate: BankQuestionCandidate, bankId: number, bankName: string | null) => void;
}) {
  const [bankId, setBankId] = useState<string>(banks[0] ? String(banks[0].id) : "");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BankQuestionCandidate[]>([]);
  const [loading, setLoading] = useState(Boolean(banks[0]));
  const [error, setError] = useState<string | null>(null);
  const searchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  async function fetchQuestions(targetBankId: string, q: string) {
    const numericId = Number(targetBankId);
    if (!numericId) return;
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({ pageSize: "20" });
      if (q.trim()) sp.set("q", q.trim());
      const res = await fetch(`/api/banks/${numericId}/questions?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "查询题目失败");
      }
      setResults(json.data.items as BankQuestionCandidate[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "查询题目失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialBankId = banks[0]?.id;
    if (!initialBankId) return;
    let cancelled = false;
    async function loadInitial() {
      try {
        const res = await fetch(`/api/banks/${initialBankId}/questions?pageSize=20`);
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "查询题目失败");
        }
        if (!cancelled) {
          setResults(json.data.items as BankQuestionCandidate[]);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "查询题目失败");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
    // 仅首次挂载拉取默认题库首屏
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (banks.length === 0) {
    return (
      <EmptyState
        icon={<Search size={20} strokeWidth={1.75} aria-hidden={true} />}
        title="暂无可用题库"
        description="请先创建个人题库或收藏系部共享题库后再从题库补题。"
      />
    );
  }

  const currentBank = banks.find((b) => String(b.id) === bankId) ?? null;

  return (
    <div className={styles.wrap}>
      <div className={styles.controls}>
        <div className={styles.bankSelect}>
          <Select
            label="选择题库"
            value={bankId}
            onValueChange={(next) => {
              setBankId(next);
              void fetchQuestions(next, query);
            }}
            options={banks.map((b) => ({
              value: String(b.id),
              label: `${b.name}（${b.questionCount} 题）`,
            }))}
          />
        </div>

        <div className={styles.searchWrap}>
          <SearchField
            label="题干关键词"
            placeholder="输入题干关键词..."
            value={query}
            onValueChange={(next) => {
              setQuery(next);
              if (searchTimerRef.current !== null) {
                window.clearTimeout(searchTimerRef.current);
              }
              searchTimerRef.current = window.setTimeout(() => {
                void fetchQuestions(bankId, next);
              }, 260);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (searchTimerRef.current !== null) {
                  window.clearTimeout(searchTimerRef.current);
                }
                void fetchQuestions(bankId, query);
              }
            }}
          />
        </div>
      </div>

      {error && (
        <Alert tone="danger" title="无法检索题库" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {loading ? (
        <div className={styles.skeletonList} aria-label="正在加载题目">
          <Skeleton lines={3} label="正在加载题目" />
          <Skeleton lines={3} label="正在加载题目" />
          <Skeleton lines={3} label="正在加载题目" />
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Search size={20} strokeWidth={1.75} aria-hidden={true} />}
          title="没有匹配的题目"
          description="换个关键词，或切换到其他题库查看。"
        />
      ) : (
        <div className={styles.resultsCard}>
          {results.map((q) => {
            const added = existingSourceIds.has(q.id);
            return (
              <div key={q.id} className={styles.resultRow}>
                <div className={styles.resultMain}>
                  <div className={styles.resultMeta}>
                    <Badge tone="neutral" size="sm">
                      {QUESTION_TYPE_LABELS[q.type]}
                    </Badge>
                    {q.unit && <span>{q.unit}</span>}
                    {q.knowledgePoint && <span>· {q.knowledgePoint}</span>}
                  </div>
                  <p className={styles.resultStem}>{q.stem}</p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={added ? "secondary" : "primary"}
                  disabled={added}
                  onClick={() => onAppend(q, Number(bankId), currentBank?.name ?? null)}
                >
                  {added ? (
                    <>
                      <Check size={14} strokeWidth={1.75} aria-hidden={true} />
                      <span>已在卷中</span>
                    </>
                  ) : (
                    <>
                      <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
                      <span>加入</span>
                    </>
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
