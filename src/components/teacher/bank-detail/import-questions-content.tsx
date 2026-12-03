"use client";

import { useState } from "react";
import { Download, RotateCcw } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";
import styles from "./import-questions-content.module.css";

type Counts = {
  total: number;
  importable: number;
  duplicates: number;
  fileDups: number;
  conflicts: number;
  invalid: number;
};

type Issue = {
  kind: "duplicate" | "fileDup" | "conflict" | "invalid";
  sheet: string;
  rowNo: number;
  reason: string;
};

type PreviewFile = {
  index: number;
  name: string;
  error?: string;
  summary: Counts;
  issues: Issue[];
};

type ChaptersPreview = { matched: string[]; toCreate: string[] };

type Preview = {
  files: PreviewFile[];
  summary: Counts;
  chaptersPreview?: ChaptersPreview;
};

type ResultFile = {
  index: number;
  name: string;
  status: "completed" | "failed" | "not_processed";
  created: number;
  duplicates: number;
  fileDups: number;
  conflicts: number;
  invalid: number;
  error?: string;
  issues: Issue[];
};

type Result = {
  files: ResultFile[];
  summary: Omit<Counts, "total" | "importable"> & { created: number };
};

const MAX_FILES = 10;
const MAX_SIZE = 20 * 1024 * 1024;
const MAX_ROWS = 20_000;
const MAX_BATCH_ROWS = 100_000;

const issueLabels: Record<Issue["kind"], string> = {
  duplicate: "库内重复",
  fileDup: "批次重复",
  conflict: "答案冲突",
  invalid: "异常",
};

const statusLabels: Record<ResultFile["status"], string> = {
  completed: "成功",
  failed: "失败",
  not_processed: "未处理",
};

function formFor(files: File[]) {
  const form = new FormData();
  files.forEach((file) => form.append("files", file));
  return form;
}

async function readResponse<T>(response: Response): Promise<T> {
  const json = await response.json();
  if (!response.ok || json.ok === false) {
    throw new Error(
      json?.error?.message ?? (typeof json?.error === "string" ? json.error : "请求失败"),
    );
  }
  return (json.ok === true ? json.data : json) as T;
}

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function issueDetails(file: PreviewFile, result?: ResultFile) {
  const usePreviewIssues =
    !result || (result.status !== "completed" && result.issues.length === 0);
  const usePreviewError = !result || (result.status !== "completed" && !result.error);
  return {
    issues: usePreviewIssues ? file.issues : result.issues,
    issueSource: usePreviewIssues ? "预检" : "确认",
    error: usePreviewError ? file.error : result.error,
    errorSource: usePreviewError ? "预检" : "确认",
  };
}

function downloadIssues(preview: Preview, result: Result | null) {
  const rows: (string | number)[][] = [
    ["文件", "状态", "来源", "工作表", "行", "类型", "原因"],
  ];
  for (const file of preview.files) {
    const final = result?.files[file.index];
    const details = issueDetails(file, final);
    const status = final ? statusLabels[final.status] : "预检";
    if (details.error) {
      rows.push([file.name, status, details.errorSource, "", "", "文件异常", details.error]);
    }
    for (const issue of details.issues) {
      rows.push([
        file.name,
        status,
        details.issueSource,
        issue.sheet,
        issue.rowNo,
        issueLabels[issue.kind],
        issue.reason,
      ]);
    }
  }
  const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "题目导入问题明细.csv";
  link.click();
  URL.revokeObjectURL(url);
}

function CountsRow({
  counts,
}: {
  counts: Pick<Counts, "duplicates" | "fileDups" | "conflicts" | "invalid"> &
    Partial<Pick<Counts, "importable">> & { created?: number };
}) {
  const items: [string, number | undefined][] = [
    ["新增", counts.created],
    ["可导入", counts.importable],
    ["库内重复", counts.duplicates],
    ["批次重复", counts.fileDups],
    ["答案冲突", counts.conflicts],
    ["异常", counts.invalid],
  ];
  return (
    <div className={styles.metricsList}>
      {items
        .filter(([, value]) => value !== undefined)
        .map(([label, value]) => (
          <span key={label} className={styles.metricItem}>
            <span>{label}</span>
            <span className={styles.metricValue}>{value}</span>
          </span>
        ))}
    </div>
  );
}

export type ImportQuestionsContentProps = {
  bankId: number;
  onBusyChange: (busy: boolean) => void;
  onDownloadTemplate: () => Promise<void>;
  onClose: () => void;
  onImported: (createdCount: number) => void;
};

export function ImportQuestionsContent({
  bankId,
  onBusyChange,
  onDownloadTemplate,
  onClose,
  onImported,
}: ImportQuestionsContentProps) {
  const [dropzoneKey, setDropzoneKey] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<"idle" | "previewing" | "importing" | "uncertain">("idle");

  const busy = phase === "previewing" || phase === "importing";

  function updatePhase(next: "idle" | "previewing" | "importing" | "uncertain") {
    setPhase(next);
    onBusyChange(next === "previewing" || next === "importing");
  }

  function resetBatch() {
    setDropzoneKey((k) => k + 1);
    setFiles([]);
    setPreview(null);
    setResult(null);
    setMessage(null);
    updatePhase("idle");
  }

  async function runPreview(next: File[]) {
    setFiles(next);
    setPreview(null);
    setResult(null);
    setMessage(null);
    if (!next.length) return;
    updatePhase("previewing");
    try {
      const response = await fetch(`/api/banks/${bankId}/questions/import/preview`, {
        method: "POST",
        body: formFor(next),
      });
      const data = await readResponse<Preview>(response);
      if (
        !Array.isArray(data.files) ||
        !data.summary ||
        data.files.length !== next.length ||
        data.files.some(
          (file) =>
            !file ||
            !Number.isInteger(file.index) ||
            file.index < 0 ||
            file.index >= next.length ||
            !file.summary ||
            !Array.isArray(file.issues),
        ) ||
        new Set(data.files.map((file) => file.index)).size !== next.length
      ) {
        throw new Error("预检响应格式不符合多文件导入协议");
      }
      setPreview({ ...data, files: [...data.files].sort((a, b) => a.index - b.index) });
      updatePhase("idle");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "预检失败，请检查表格格式后重试");
      updatePhase("idle");
    }
  }

  function handleFilesChange(selected: File[]) {
    if (busy) return;
    if (selected.length === 0) {
      setFiles([]);
      setPreview(null);
      setResult(null);
      setMessage(null);
      return;
    }
    const valid = selected.filter(
      (file) =>
        file.name.toLowerCase().endsWith(".xlsx") && file.size > 0 && file.size <= MAX_SIZE,
    );
    const rejected = selected.filter((file) => !valid.includes(file));
    const notice = rejected.length
      ? `已跳过 ${rejected.map((f) => f.name).join("、")}：请选择非空且不超过 20MB 的 .xlsx 文件`
      : null;

    if (!valid.length) {
      setFiles([]);
      setPreview(null);
      setMessage(notice);
      return;
    }
    void runPreview(valid).then(() => {
      if (notice) setMessage(notice);
    });
  }

  async function confirmImport() {
    if (!preview || busy || result || phase === "uncertain") return;
    updatePhase("importing");
    setMessage(null);
    try {
      const response = await fetch(`/api/banks/${bankId}/questions/import/confirm`, {
        method: "POST",
        body: formFor(files),
      });
      const data = await readResponse<Result>(response);
      if (
        !Array.isArray(data.files) ||
        !data.summary ||
        data.files.length !== files.length ||
        data.files.some(
          (file) =>
            !file ||
            !Number.isInteger(file.index) ||
            file.index < 0 ||
            file.index >= files.length ||
            !["completed", "failed", "not_processed"].includes(file.status) ||
            !Array.isArray(file.issues),
        ) ||
        new Set(data.files.map((file) => file.index)).size !== files.length
      ) {
        throw new Error("导入响应格式不符合多文件导入协议");
      }
      setResult({ ...data, files: [...data.files].sort((a, b) => a.index - b.index) });
      updatePhase("idle");
      onImported(data.summary.created);
    } catch (error) {
      setMessage(
        `${error instanceof Error ? error.message : "导入请求失败"}。导入结果未确认，请核对题库后再重新选择文件。`,
      );
      updatePhase("uncertain");
      onImported(0);
    }
  }

  const overLimit =
    !!preview &&
    (preview.files.reduce((total, file) => total + (file.error ? 0 : file.summary.total), 0) >
      MAX_BATCH_ROWS ||
      preview.files.some((file) => !file.error && file.summary.total > MAX_ROWS));
  const canImport =
    !!preview && preview.summary.importable > 0 && !overLimit && phase === "idle" && !result;
  const hasIssues =
    !!preview &&
    preview.files.some((file) => {
      const details = issueDetails(file, result?.files[file.index]);
      return details.error || details.issues.length > 0;
    });

  return (
    <div className={styles.wrap}>
      <div className={styles.topBar}>
        <p className={styles.limitNote}>
          支持多选 .xlsx 文件，单文件不超过 20MB，单批不超过 10 万题。
        </p>
        <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onDownloadTemplate}>
          <Download size={14} strokeWidth={1.75} aria-hidden={true} />
          <span>下载导入模板</span>
        </Button>
      </div>

      {result || phase === "uncertain" ? (
        <div className={styles.topBar}>
          <span className={styles.limitNote}>本次导入已结束，可关闭弹窗或重新选文件开始新一批。</span>
          <Button type="button" variant="secondary" size="sm" onClick={resetBatch}>
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden={true} />
            <span>开始新一批</span>
          </Button>
        </div>
      ) : (
        <FileDropzone
          key={dropzoneKey}
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          multiple
          maxFiles={MAX_FILES}
          maxSize={MAX_SIZE}
          compactAt={2}
          label={phase === "previewing" ? "正在预检表格…" : "选择或拖入 Excel 文件"}
          description="支持一次上传最多 10 个 .xlsx 题库文件"
          note="将自动校验题干重复与答案格式冲突"
          dropLabel="松开以加入预检"
          onFilesChange={handleFilesChange}
        />
      )}

      {message && (
        <Alert tone="danger" title="导入提示" onDismiss={() => setMessage(null)}>
          {message}
        </Alert>
      )}

      {overLimit && (
        <Alert tone="danger" title="超出数量上限">
          单批总行数超过 10 万或单文件超过 2 万行，请移除超限文件后重新预检。
        </Alert>
      )}

      {preview && (
        <div className={styles.summaryRow}>
          <CountsRow counts={result ? result.summary : preview.summary} />
          {hasIssues && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => downloadIssues(preview, result)}
            >
              <Download size={14} strokeWidth={1.75} aria-hidden={true} />
              <span>导出问题明细</span>
            </Button>
          )}
        </div>
      )}

      {preview?.chaptersPreview &&
        (preview.chaptersPreview.matched.length > 0 ||
          preview.chaptersPreview.toCreate.length > 0) && (
          <div className={styles.chaptersBox}>
            <div className={styles.chaptersSummary}>
              <span className={styles.chaptersTitle}>课程章节同步</span>
              <span>匹配已有大纲 {preview.chaptersPreview.matched.length} 章</span>
              {preview.chaptersPreview.toCreate.length > 0 && (
                <span>自动新建 {preview.chaptersPreview.toCreate.length} 章</span>
              )}
            </div>
            {preview.chaptersPreview.toCreate.length > 0 && (
              <div className={styles.chaptersList}>
                {preview.chaptersPreview.toCreate.map((name) => (
                  <span key={name}>+ {name}</span>
                ))}
              </div>
            )}
          </div>
        )}

      {preview && files.length > 0 && (
        <div className={styles.fileResults}>
          {files.map((file, index) => {
            const checked = preview.files[index];
            const completed = result?.files[index];
            const details = checked ? issueDetails(checked, completed) : null;
            return (
              <div key={`${index}-${file.name}-${file.lastModified}`} className={styles.fileResultRow}>
                <div className={styles.fileHeader}>
                  <span className={styles.fileName}>{file.name}</span>
                  {completed && (
                    <span
                      className={`${styles.fileStatus} ${
                        completed.status === "completed"
                          ? styles.statusSuccess
                          : completed.status === "failed"
                            ? styles.statusDanger
                            : styles.statusMuted
                      }`}
                    >
                      {statusLabels[completed.status]}
                    </span>
                  )}
                </div>

                {details?.error && (
                  <p className={styles.fileError}>
                    {completed && details.errorSource === "预检" ? "预检：" : ""}
                    {details.error}
                  </p>
                )}

                {checked && <CountsRow counts={completed ?? checked.summary} />}

                {details && details.issues.length > 0 && (
                  <details className={styles.issueDetails}>
                    <summary className={styles.issueSummary}>
                      {completed && details.issueSource === "预检" ? "预检问题" : "问题明细"}（
                      {details.issues.length}）
                    </summary>
                    <ul className={styles.issueList}>
                      {details.issues.slice(0, 100).map((issue, i) => (
                        <li key={i} className={styles.issueItem}>
                          {issue.sheet} · 第 {issue.rowNo} 行 · {issueLabels[issue.kind]}：
                          {issue.reason}
                        </li>
                      ))}
                    </ul>
                    {details.issues.length > 100 && (
                      <p className={styles.limitNote}>仅展示前 100 条，完整明细请点击导出。</p>
                    )}
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!preview && files.length > 0 && !busy && phase === "idle" && (
        <div>
          <Button type="button" variant="secondary" size="sm" onClick={() => void runPreview(files)}>
            重新预检
          </Button>
        </div>
      )}

      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
          {result || phase === "uncertain" ? "关闭" : "取消"}
        </Button>
        {!result && phase !== "uncertain" && (
          <Button
            type="button"
            variant="primary"
            loading={phase === "importing"}
            disabled={!canImport}
            onClick={confirmImport}
          >
            {phase === "importing"
              ? "正在导入…"
              : preview
                ? `确认导入 ${preview.summary.importable} 题`
                : "确认导入"}
          </Button>
        )}
      </div>
    </div>
  );
}
