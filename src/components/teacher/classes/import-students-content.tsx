"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";
import styles from "./import-students-content.module.css";

type RawRow = { rowNo: number; studentNo: string; name: string };

type StudentImportPreview = {
  importable: (RawRow & { kind: string })[];
  skipped: (RawRow & { reason: string })[];
  alreadyInClass: RawRow[];
  nameConflicts: (RawRow & { existingName: string })[];
  fileDupRows: (RawRow & { firstRow: number })[];
  invalid: (RawRow & { reason: string })[];
  truncated: boolean;
  summary: {
    total: number;
    importable: number;
    skipped: number;
    alreadyInClass: number;
    nameConflicts: number;
    fileDup: number;
    invalid: number;
  };
};

const MAX_SIZE = 2 * 1024 * 1024;

export function ImportStudentsContent({
  classId,
  onCancel,
  onImported,
}: {
  classId: number;
  onCancel: () => void;
  onImported: (result: {
    createdStudents: number;
    enrolled: number;
    skipped: number;
    nameConflicts: number;
    invalid: number;
  }) => Promise<void> | void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StudentImportPreview | null>(null);
  const [phase, setPhase] = useState<"idle" | "previewing" | "importing">("idle");
  const [error, setError] = useState<string | null>(null);
  const [dropzoneKey, setDropzoneKey] = useState(0);

  async function runPreview(selectedFile: File) {
    setPhase("previewing");
    setError(null);
    setPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const res = await fetch(`/api/classes/${classId}/students/preview`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "预检失败，请检查模板格式");
      }
      setFile(selectedFile);
      setPreview(json.data as StudentImportPreview);
    } catch (err) {
      setFile(null);
      setDropzoneKey((k) => k + 1);
      setError(err instanceof Error ? err.message : "预检失败");
    } finally {
      setPhase("idle");
    }
  }

  function handleFilesChange(files: File[]) {
    if (phase !== "idle") return;
    if (files.length === 0) {
      setFile(null);
      setPreview(null);
      setError(null);
      return;
    }
    const chosen = files[0];
    if (!chosen.name.toLowerCase().endsWith(".xlsx")) {
      setError("请上传 .xlsx 格式的 Excel 文件");
      setDropzoneKey((k) => k + 1);
      return;
    }
    if (chosen.size > MAX_SIZE) {
      setError("文件大小不能超过 2MB");
      setDropzoneKey((k) => k + 1);
      return;
    }
    void runPreview(chosen);
  }

  async function confirmImport() {
    if (!file || !preview || preview.summary.importable <= 0 || phase !== "idle") return;
    setPhase("importing");
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/classes/${classId}/students/import`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "导入失败");
      }
      await onImported(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";
  const canImport = Boolean(preview && preview.summary.importable > 0 && !busy);

  return (
    <div className={styles.wrap}>
      <div className={styles.topBar}>
        <p className={styles.limitNote}>仅包含学号与姓名两列，文件上限 2MB。</p>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            const a = document.createElement("a");
            a.href = "/api/students/template";
            a.download = "";
            a.click();
          }}
        >
          <Download size={16} strokeWidth={1.75} aria-hidden={true} />
          <span>下载导入模板</span>
        </Button>
      </div>

      {error && (
        <Alert tone="danger" title="无法处理文件" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <FileDropzone
        key={dropzoneKey}
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        multiple={false}
        maxFiles={1}
        maxSize={MAX_SIZE}
        label={phase === "previewing" ? "正在预检名单..." : "选择或拖入学生名单 Excel"}
        description="支持模板导出的 .xlsx 文件"
        note="上传后将自动预检冲突与重复项"
        onFilesChange={handleFilesChange}
      />

      {preview && (
        <>
          <div className={styles.summaryRow}>
            <span className={styles.metricItem}>
              <span>可导入</span>
              <span className={`${styles.metricValue} ${styles.metricSuccess}`}>
                {preview.summary.importable}
              </span>
            </span>
            <span className={styles.metricItem}>
              <span>已在本班</span>
              <span className={styles.metricValue}>{preview.summary.alreadyInClass}</span>
            </span>
            <span className={styles.metricItem}>
              <span>已属别班</span>
              <span className={`${styles.metricValue} ${styles.metricWarning}`}>
                {preview.summary.skipped}
              </span>
            </span>
            <span className={styles.metricItem}>
              <span>姓名冲突</span>
              <span className={`${styles.metricValue} ${styles.metricWarning}`}>
                {preview.summary.nameConflicts}
              </span>
            </span>
            <span className={styles.metricItem}>
              <span>文件重复</span>
              <span className={`${styles.metricValue} ${styles.metricWarning}`}>
                {preview.summary.fileDup}
              </span>
            </span>
            <span className={styles.metricItem}>
              <span>格式异常</span>
              <span className={`${styles.metricValue} ${styles.metricDanger}`}>
                {preview.summary.invalid}
              </span>
            </span>
          </div>

          {preview.truncated && (
            <Alert tone="warning" title="行数已截断">
              文件行数过多，仅预检前 1000 行。
            </Alert>
          )}

          <div className={styles.sectionsList}>
            <PreviewIssueSection
              title="格式异常"
              tone="danger"
              rows={preview.invalid.map((r) => ({
                rowNo: r.rowNo,
                text: `${r.studentNo || "(空)"} ${r.name || ""} · ${r.reason}`,
              }))}
            />
            <PreviewIssueSection
              title="姓名冲突（不会自动覆盖）"
              tone="warning"
              rows={preview.nameConflicts.map((r) => ({
                rowNo: r.rowNo,
                text: `${r.studentNo} 文件「${r.name}」与系统「${r.existingName}」不一致`,
              }))}
            />
            <PreviewIssueSection
              title="已属别班（跳过）"
              tone="warning"
              rows={preview.skipped.map((r) => ({
                rowNo: r.rowNo,
                text: `${r.studentNo} ${r.name} · ${r.reason}`,
              }))}
            />
            <PreviewIssueSection
              title="文件内重复（跳过）"
              tone="warning"
              rows={preview.fileDupRows.map((r) => ({
                rowNo: r.rowNo,
                text: `${r.studentNo} 与第 ${r.firstRow} 行重复`,
              }))}
            />
            <PreviewIssueSection
              title="已在本班（无需重复导入）"
              tone="neutral"
              rows={preview.alreadyInClass.map((r) => ({
                rowNo: r.rowNo,
                text: `${r.studentNo} ${r.name}`,
              }))}
            />
          </div>
        </>
      )}

      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          取消
        </Button>
        <Button
          type="button"
          variant="primary"
          loading={phase === "importing"}
          disabled={!canImport}
          onClick={confirmImport}
        >
          {preview ? `确认导入 ${preview.summary.importable} 人` : "确认导入"}
        </Button>
      </div>
    </div>
  );
}

function PreviewIssueSection({
  title,
  tone,
  rows,
}: {
  title: string;
  tone: "danger" | "warning" | "neutral";
  rows: { rowNo: number; text: string }[];
}) {
  if (rows.length === 0) return null;
  return (
    <section className={styles.issueSection} data-tone={tone}>
      <h3 className={styles.sectionTitle}>
        {title}（{rows.length}）
      </h3>
      <ul className={styles.issueList}>
        {rows.map((r, i) => (
          <li key={`${r.rowNo}-${i}`} className={styles.issueRow}>
            <span className={styles.rowNo}>第 {r.rowNo} 行</span> · {r.text}
          </li>
        ))}
      </ul>
    </section>
  );
}
