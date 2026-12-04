"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { QUESTION_TYPE_LABELS } from "@/lib/question";
import type { PaperPreviewDetail, WizardPaperOption } from "./types";
import styles from "./paper-preview-overlay.module.css";

function PreviewBody({
  paper,
  detail,
  loading,
  error,
  selectedPaperId,
  onRetry,
  onSelectPaper,
  onClose,
}: {
  paper: WizardPaperOption;
  detail: PaperPreviewDetail | null;
  loading: boolean;
  error: string | null;
  selectedPaperId: number | null;
  onRetry: () => void;
  onSelectPaper: (paper: WizardPaperOption) => void;
  onClose: () => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const isSelected = selectedPaperId === paper.id;

  function toggleExpand(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className={styles.overlayBody}>
      <div className={styles.metaStrip}>
        {paper.subject && (
          <span className={styles.subjectChip}>
            <span
              className={styles.dot6}
              style={{ backgroundColor: paper.subjectColor ?? "var(--accent)" }}
              aria-hidden="true"
            />
            <span>{paper.subject}</span>
          </span>
        )}
        <span>{paper.questionCount} 题</span>
        <span>·</span>
        <span>总分 {paper.totalScore} 分</span>
        <span>·</span>
        <span>{paper.ownerName}</span>
      </div>

      {detail?.description && <p className={styles.description}>{detail.description}</p>}

      {loading && (
        <div className={styles.skeletonList} aria-label="正在加载试卷题目">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className={styles.skeletonItem}>
              <Skeleton label="正在加载题目" lines={2} />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className={styles.errorBlock}>
          <Alert tone="danger" title="加载试卷失败">
            {error}
          </Alert>
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            重新加载
          </Button>
        </div>
      )}

      {!loading && !error && detail && (
        <ScrollArea className={styles.questionScroll} fade={14} label="试卷题目清单">
          <div className={styles.questionList}>
            {detail.questions.map((q) => {
              const expanded = expandedIds.has(q.id);
              return (
                <div key={q.id} className={styles.questionRow}>
                  <div className={styles.questionTop}>
                    <span className={styles.questionOrder}>#{q.order}</span>
                    <span className={styles.questionMeta}>
                      {QUESTION_TYPE_LABELS[q.type]} · {q.score} 分
                      {q.sourceBankName ? ` · ${q.sourceBankName}` : ""}
                    </span>
                  </div>
                  <p
                    className={styles.questionStem}
                    data-clamped={!expanded ? "true" : undefined}
                    onClick={() => toggleExpand(q.id)}
                  >
                    {q.stem}
                  </p>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      )}

      <div className={styles.overlayFooter}>
        <Button type="button" variant="secondary" size="md" onClick={onClose}>
          关闭
        </Button>
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => {
            onSelectPaper(paper);
            onClose();
          }}
        >
          {isSelected ? "保持选用此试卷" : "选用此试卷"}
        </Button>
      </div>
    </div>
  );
}

export function PaperPreviewOverlay({
  paper,
  open,
  onOpenChange,
  isDesktop,
  selectedPaperId,
  onSelectPaper,
}: {
  paper: WizardPaperOption | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isDesktop: boolean;
  selectedPaperId: number | null;
  onSelectPaper: (paper: WizardPaperOption) => void;
}) {
  const activePaper = useDrawerItem(paper);
  const cacheRef = useRef<Map<number, PaperPreviewDetail>>(new Map());
  const [detail, setDetail] = useState<PaperPreviewDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!open || !paper) return;
    const cached = cacheRef.current.get(paper.id);
    if (cached) {
      setDetail(cached);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/papers/${paper.id}`)
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (cancelled) return;
        if (!ok || !json.ok) {
          throw new Error(json?.error?.message ?? "无法读取试卷题目");
        }
        const loaded = json.data as PaperPreviewDetail;
        cacheRef.current.set(paper.id, loaded);
        setDetail(loaded);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "加载失败，请重试");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, paper, reloadTick]);

  const title = activePaper ? activePaper.name : "试卷预览";

  if (isDesktop) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent
          side="right"
          title={title}
          description="核对卷面题序与分值后可直接选用。"
        >
          {activePaper && (
            <PreviewBody
              key={activePaper.id}
              paper={activePaper}
              detail={detail}
              loading={loading}
              error={error}
              selectedPaperId={selectedPaperId}
              onRetry={() => {
                cacheRef.current.delete(activePaper.id);
                setReloadTick((t) => t + 1);
              }}
              onSelectPaper={onSelectPaper}
              onClose={() => onOpenChange(false)}
            />
          )}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description="核对卷面题序与分值后可直接选用。"
      detents={[0.62, 0.94]}
      initialDetent={1}
      closeLabel="关闭"
    >
      {activePaper && (
        <PreviewBody
          key={activePaper.id}
          paper={activePaper}
          detail={detail}
          loading={loading}
          error={error}
          selectedPaperId={selectedPaperId}
          onRetry={() => setReloadTick((t) => t + 1)}
          onSelectPaper={onSelectPaper}
          onClose={() => onOpenChange(false)}
        />
      )}
    </BottomSheet>
  );
}
