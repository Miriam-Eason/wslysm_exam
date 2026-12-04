"use client";

import { useEffect, useState } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogClose, DialogContent } from "@/components/arc/dialog/dialog";
import { Input } from "@/components/arc/input/input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { toDatetimeLocalValue } from "./types";
import styles from "./exam-lifecycle-dialogs.module.css";

export type CloseExamTarget = {
  id: number;
  name: string;
  type: "EXAM" | "PRACTICE";
  classCount: number;
  inProgressCount: number;
  alreadyClosed: boolean;
};

export type CloseExamResult = {
  examName: string;
  collectedCount: number;
  inProgressCount: number;
  collectInProgress: boolean;
  alreadyClosed: boolean;
};

export type ReopenExamTarget = {
  id: number;
  name: string;
  deadline: string | null;
};

export type EditDeadlineTarget = {
  id: number;
  name: string;
  deadline: string | null;
};

export function formatCloseExamToast(result: CloseExamResult): string {
  if (result.alreadyClosed) {
    return `已收缴「${result.examName}」${result.collectedCount} 份作答并判分`;
  }
  if (result.collectInProgress) {
    return `已结束并收卷「${result.examName}」（判分 ${result.collectedCount} 份）`;
  }
  return result.inProgressCount > 0
    ? `已暂停开放「${result.examName}」（保留 ${result.inProgressCount} 份作答进度）`
    : `已结束「${result.examName}」`;
}

function CloseExamBody({
  target,
  liveCount,
  onDone,
  onClose,
}: {
  target: CloseExamTarget;
  liveCount: number;
  onDone: (result: CloseExamResult) => void;
  onClose: () => void;
}) {
  const [collectMode, setCollectMode] = useState<"collect" | "pause">("collect");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    const collectInProgress = target.alreadyClosed
      ? true
      : liveCount > 0 && collectMode === "collect";

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/exams/${target.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectInProgress }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "操作失败");
      }
      onClose();
      onDone({
        examName: target.name,
        collectedCount: json.data.collectedCount ?? 0,
        inProgressCount: json.data.inProgressCount ?? 0,
        collectInProgress,
        alreadyClosed: target.alreadyClosed,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  const confirmLabel = target.alreadyClosed
    ? "确认收缴并判分"
    : liveCount === 0
      ? "确认结束"
      : collectMode === "collect"
        ? "确认收卷并判分"
        : "确认暂停开放";

  return (
    <div className={styles.stack}>
      {error && (
        <Alert tone="danger" title="操作失败" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {!target.alreadyClosed && liveCount > 0 && (
        <div className={styles.modeGroup} role="radiogroup" aria-label="作答中草稿处理方式">
          <button
            type="button"
            role="radio"
            aria-checked={collectMode === "collect"}
            disabled={busy}
            className={styles.modeOption}
            data-selected={collectMode === "collect" ? "true" : undefined}
            onClick={() => setCollectMode("collect")}
          >
            <span className={styles.radioDot} aria-hidden="true">
              {collectMode === "collect" && <span className={styles.radioInner} />}
            </span>
            <span className={styles.modeText}>
              <span className={styles.modeTitle}>一键收卷并判分（默认）</span>
              <span className={styles.modeDesc}>
                结束开放，并将这 {liveCount} 份作答按已保存进度自动交卷判分。
              </span>
            </span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={collectMode === "pause"}
            disabled={busy}
            className={styles.modeOption}
            data-selected={collectMode === "pause" ? "true" : undefined}
            onClick={() => setCollectMode("pause")}
          >
            <span className={styles.radioDot} aria-hidden="true">
              {collectMode === "pause" && <span className={styles.radioInner} />}
            </span>
            <span className={styles.modeText}>
              <span className={styles.modeTitle}>仅暂停开放（保留进度）</span>
              <span className={styles.modeDesc}>
                锁定作答入口但不替学生交卷，再次开放后可继续作答。
              </span>
            </span>
          </button>
        </div>
      )}

      <div className={styles.footer}>
        <DialogClose asChild>
          <Button type="button" variant="secondary" disabled={busy}>
            取消
          </Button>
        </DialogClose>
        <Button
          type="button"
          variant="primary"
          loading={busy}
          disabled={busy}
          onClick={() => void handleConfirm()}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}

export function CloseExamDialog({
  target,
  onOpenChange,
  onDone,
}: {
  target: CloseExamTarget | null;
  onOpenChange: (open: boolean) => void;
  onDone: (result: CloseExamResult) => void;
}) {
  const [fetched, setFetched] = useState<{ id: number; count: number } | null>(null);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    fetch(`/api/exams/${target.id}?metaOnly=1`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json?.ok && typeof json.data?.inProgressCount === "number") {
          setFetched({ id: target.id, count: json.data.inProgressCount });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [target]);

  const liveCount =
    target && fetched?.id === target.id ? fetched.count : (target?.inProgressCount ?? 0);

  const classScopeText =
    target && target.classCount > 1
      ? `将作用于全部 ${target.classCount} 个参与班级。`
      : "";

  const title = !target
    ? "结束考试"
    : target.alreadyClosed
      ? `收缴「${target.name}」未交草稿`
      : `结束「${target.name}」`;

  const description = !target
    ? undefined
    : target.alreadyClosed
      ? `当前有 ${liveCount} 名学生保留未提交作答，确认后将按最后保存进度立即判分。${classScopeText}`
      : liveCount > 0
        ? `当前有 ${liveCount} 名学生正在作答。${classScopeText}`
        : `当前无学生正在作答，结束后将关闭作答入口，可随时继续开放。${classScopeText}`;

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        {target && (
          <CloseExamBody
            key={`${target.id}-${target.alreadyClosed ? "collect" : "close"}`}
            target={target}
            liveCount={liveCount}
            onDone={onDone}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type ReopenMode = "none" | "30m" | "2h" | "custom";

function ReopenExamBody({
  target,
  onDone,
  onClose,
}: {
  target: ReopenExamTarget;
  onDone: (result: { examName: string; deadline: string | null }) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<ReopenMode>("none");
  const [customDeadline, setCustomDeadline] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 2 * 3600_000).toISOString()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    let nextDeadline: string | null = null;
    if (mode === "30m") {
      nextDeadline = new Date(Date.now() + 30 * 60_000).toISOString();
    } else if (mode === "2h") {
      nextDeadline = new Date(Date.now() + 2 * 3600_000).toISOString();
    } else if (mode === "custom") {
      if (!customDeadline) {
        setError("请选择新的截止时间");
        return;
      }
      const parsed = new Date(customDeadline);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setError("截止时间必须晚于当前时间");
        return;
      }
      nextDeadline = parsed.toISOString();
    }

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/exams/${target.id}/reopen`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deadline: nextDeadline }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "重新开放失败");
      }
      onClose();
      onDone({
        examName: target.name,
        deadline: json.data.deadline ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "重新开放失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.stack}>
      {error && (
        <Alert tone="danger" title="无法继续开放" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <SegmentedControl
        label="截止时间设置"
        fullWidth
        value={mode}
        onValueChange={(next) => {
          setMode(next as ReopenMode);
          setError(null);
        }}
        options={[
          { value: "none", label: "不设截止" },
          { value: "30m", label: "+30 分钟" },
          { value: "2h", label: "+2 小时" },
          { value: "custom", label: "自定义" },
        ]}
      />

      {mode === "custom" && (
        <Input
          label="新截止时间"
          type="datetime-local"
          value={customDeadline}
          onChange={(ev) => {
            setCustomDeadline(ev.target.value);
            setError(null);
          }}
          disabled={busy}
        />
      )}

      <div className={styles.footer}>
        <DialogClose asChild>
          <Button type="button" variant="secondary" disabled={busy}>
            取消
          </Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={busy} disabled={busy}>
          确认继续开放
        </Button>
      </div>
    </form>
  );
}

export function ReopenExamDialog({
  target,
  onOpenChange,
  onDone,
}: {
  target: ReopenExamTarget | null;
  onOpenChange: (open: boolean) => void;
  onDone: (result: { examName: string; deadline: string | null }) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent
        title={target ? `继续开放「${target.name}」` : "继续开放"}
        description="原截止时间已过期，请选择重新开放后的截止设置。"
      >
        {target && (
          <ReopenExamBody
            key={target.id}
            target={target}
            onDone={onDone}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditDeadlineBody({
  target,
  onDone,
  onClose,
}: {
  target: EditDeadlineTarget;
  onDone: (result: { examName: string; deadline: string | null }) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(() =>
    target.deadline ? toDatetimeLocalValue(target.deadline) : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitDeadline(nextIso: string | null) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/exams/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deadline: nextIso }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "修改截止时间失败");
      }
      onClose();
      onDone({ examName: target.name, deadline: nextIso });
    } catch (err) {
      setError(err instanceof Error ? err.message : "修改截止时间失败");
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!value) {
      void submitDeadline(null);
      return;
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      setError("请输入有效的截止时间");
      return;
    }
    void submitDeadline(parsed.toISOString());
  }

  return (
    <form onSubmit={handleSubmit} className={styles.stack}>
      {error && (
        <Alert tone="danger" title="无法修改" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Input
        label="截止时间（可选）"
        type="datetime-local"
        value={value}
        onChange={(ev) => {
          setValue(ev.target.value);
          setError(null);
        }}
        disabled={busy}
      />

      <div className={styles.inlineRow}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy || value === ""}
          onClick={() => {
            setValue("");
            setError(null);
          }}
        >
          设为不限截止
        </Button>

        <div className={styles.footerCompact}>
          <DialogClose asChild>
            <Button type="button" variant="secondary" disabled={busy}>
              取消
            </Button>
          </DialogClose>
          <Button type="submit" variant="primary" loading={busy} disabled={busy}>
            保存
          </Button>
        </div>
      </div>
    </form>
  );
}

export function EditDeadlineDialog({
  target,
  onOpenChange,
  onDone,
}: {
  target: EditDeadlineTarget | null;
  onOpenChange: (open: boolean) => void;
  onDone: (result: { examName: string; deadline: string | null }) => void;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent
        title={target ? `修改截止时间 · ${target.name}` : "修改截止时间"}
        description="留空表示不设截止时间，可随时手动结束收卷。"
      >
        {target && (
          <EditDeadlineBody
            key={`${target.id}-${target.deadline ?? "none"}`}
            target={target}
            onDone={onDone}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
