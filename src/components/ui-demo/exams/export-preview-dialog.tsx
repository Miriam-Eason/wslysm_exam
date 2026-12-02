"use client";

import { useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import type { SortState } from "@/components/arc/sortable-data-table/sortable-data-table";
import { Switch } from "@/components/arc/switch/switch";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import type { ExamStats } from "@/lib/stats";
import {
  canvasToPngBlob,
  createScoreSheetCanvas,
  type ScoreSheetRow,
} from "./render-score-sheet-image";
import { formatExamDateTime } from "./types";
import styles from "./export-preview-dialog.module.css";

function fmtScore(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function scoreToneOf(score: number, maxScore: number): "danger" | "warning" | "success" {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio < 0.6) return "danger";
  if (ratio < 0.8) return "warning";
  return "success";
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ExportPreviewDialog({
  open,
  onOpenChange,
  exam,
  stats,
  selectedClassId,
  scopeLabel,
  rows,
  sortState,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam: { id: number; name: string; type: "EXAM" | "PRACTICE" };
  stats: ExamStats;
  selectedClassId: string;
  scopeLabel: string;
  rows: ScoreSheetRow[];
  sortState: SortState;
}) {
  const { toast } = useToastStack();
  const [showRank, setShowRank] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const examTypeLabel = exam.type === "PRACTICE" ? "练习" : "考试";
  const avgStr =
    stats.submittedCount > 0 ? `${fmtScore(Number(stats.avgScore.toFixed(1)))} 分` : "-";
  const passStr =
    stats.submittedCount > 0 ? `${Math.round(stats.passRate * 100)}%` : "-";
  const safeBaseName =
    exam.name.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 60) || "exam_stats";

  async function handleShareImage() {
    setSharing(true);
    try {
      const canvas = createScoreSheetCanvas({
        examName: exam.name,
        examType: exam.type,
        scopeLabel,
        stats,
        rows,
        showRank,
        exportTimeLabel: formatExamDateTime(new Date().toISOString()),
      });
      const blobPromise = canvasToPngBlob(canvas);

      // 在点击同步链路中写入剪切板，确保 Safari / Chrome 保留用户激活状态
      let clipboardPromise: Promise<boolean> = Promise.resolve(false);
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === "function" &&
        typeof ClipboardItem !== "undefined"
      ) {
        clipboardPromise = navigator.clipboard
          .write([new ClipboardItem({ "image/png": blobPromise })])
          .then(() => true)
          .catch(() => false);
      }

      const [blob, copied] = await Promise.all([blobPromise, clipboardPromise]);
      triggerDownload(blob, `${safeBaseName}_成绩单.png`);

      if (copied) {
        toast({ type: "success", title: "已保存成绩单图片并复制到剪切板" });
      } else {
        toast({
          type: "info",
          title: "已保存成绩单图片",
          description: "当前浏览器环境未授予剪切板写入权限，已为你保存图片文件。",
        });
      }
    } catch (err) {
      toast({
        type: "error",
        title: err instanceof Error ? err.message : "生成分享图片失败",
      });
    } finally {
      setSharing(false);
    }
  }

  async function handleDownloadExcel() {
    setDownloading(true);
    try {
      const qs = new URLSearchParams({
        sortBy: sortState.key,
        sortDir: sortState.direction,
        showRank: showRank ? "1" : "0",
      });
      if (selectedClassId) qs.set("classId", selectedClassId);

      const res = await fetch(`/api/exams/${exam.id}/stats/export?${qs.toString()}`);
      if (!res.ok) throw new Error("导出失败");

      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") ?? "";
      const m = cd.match(/filename\*=UTF-8''(.+)/);
      const filename = m ? decodeURIComponent(m[1]) : `${safeBaseName}_成绩单.xlsx`;
      triggerDownload(blob, filename);
      toast({ type: "success", title: "成绩单已导出（.xlsx）" });
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "导出失败" });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="成绩单导出预览"
        description="按当前学生作答表排序实时生成，支持分享图片或下载 Excel 成绩单。"
        className={styles.dialogContent}
      >
        <div className={styles.dialogStack}>
          <div className={styles.sheetCard}>
            <div className={styles.sheetHeader}>
              <h3 className={styles.sheetTitle}>
                【{examTypeLabel}】{exam.name} · 班级成绩总览
              </h3>
              <div className={styles.sheetSummary}>
                统计范围：{scopeLabel} · 应考 {stats.totalStudents} 人 · 已交{" "}
                {stats.submittedCount} 人 · 满分 {fmtScore(stats.maxScore)} 分 · 平均{" "}
                {avgStr} · 及格率 {passStr}
              </div>
            </div>

            <ScrollArea
              className={styles.previewScroll}
              fade={12}
              label="成绩单表格预览"
            >
              <div className={styles.previewTableWrap}>
                <table className={styles.previewTable}>
                  <thead>
                    <tr>
                      {showRank && <th>排名</th>}
                      <th>学号</th>
                      <th>姓名</th>
                      <th>得分（满分{fmtScore(stats.maxScore)}）</th>
                      <th>作答次数</th>
                      <th>提交时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={showRank ? 6 : 5}
                          className={styles.mutedCell}
                        >
                          暂无学生数据
                        </td>
                      </tr>
                    ) : (
                      rows.map((row) => {
                        const score = row.score ?? 0;
                        const tone = scoreToneOf(score, stats.maxScore);
                        return (
                          <tr key={row.studentId}>
                            {showRank && (
                              <td className={row.submitted ? undefined : styles.mutedCell}>
                                {row.rankLabel}
                              </td>
                            )}
                            <td>{row.studentNo}</td>
                            <td className={styles.nameCell}>{row.name}</td>
                            <td>
                              {row.submitted && row.score !== null ? (
                                <span className={styles.scoreCell} data-tone={tone}>
                                  {fmtScore(score)} / {fmtScore(stats.maxScore)}
                                </span>
                              ) : (
                                <span className={styles.mutedCell}>未交卷</span>
                              )}
                            </td>
                            <td>{row.attemptCount}</td>
                            <td className={row.submitted ? undefined : styles.mutedCell}>
                              {row.submittedLabel}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </ScrollArea>
          </div>

          <p className={styles.sheetNote}>
            下载的 Excel 成绩单将按此顺序同步输出「班级成绩总览」与「小分统计和数据汇总」两张工作表。
          </p>

          <div className={styles.footerBar}>
            <Switch
              label="显示排名"
              checked={showRank}
              onCheckedChange={setShowRank}
            />

            <div className={styles.footerActions}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={sharing}
                disabled={sharing || downloading}
                onClick={() => void handleShareImage()}
              >
                <Share2 size={15} strokeWidth={1.75} aria-hidden={true} />
                <span>{sharing ? "生成中" : "分享图片"}</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={downloading}
                disabled={downloading || sharing}
                onClick={() => void handleDownloadExcel()}
              >
                <Download size={15} strokeWidth={1.75} aria-hidden={true} />
                <span>{downloading ? "下载中" : "下载成绩单"}</span>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
