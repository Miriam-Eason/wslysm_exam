"use client";

import { useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { ScrollArea } from "@/components/arc/scroll-area/scroll-area";
import type { SortState } from "@/components/arc/sortable-data-table/sortable-data-table";
import { Switch } from "@/components/arc/switch/switch";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import type {
  ClassMonitorOverview,
  MonitorParticipationType,
  MonitorRangePreset,
} from "@/lib/teacher-monitor";
import { formatDateTime, formatDuration } from "./formatters";
import {
  canvasToPngBlob,
  createMonitorSheetCanvas,
  type MonitorSheetRow,
} from "./render-monitor-sheet-image";
import styles from "./monitor-export-dialog.module.css";

const PARTICIPATION_LABEL: Record<MonitorParticipationType, string> = {
  both: "双线学习",
  exam_only: "仅练习/考试",
  practice_only: "仅自主刷题",
  inactive: "未学习",
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MonitorExportDialog({
  open,
  onOpenChange,
  overview,
  subjectKey,
  range,
  startDate,
  endDate,
  filteredRows,
  allRows,
  hasActiveFilter,
  statusFilter,
  activeParticipation,
  query,
  sortState,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overview: ClassMonitorOverview;
  subjectKey: string;
  range: MonitorRangePreset;
  startDate: string;
  endDate: string;
  filteredRows: MonitorSheetRow[];
  allRows: MonitorSheetRow[];
  hasActiveFilter: boolean;
  statusFilter: "all" | "active" | "inactive";
  activeParticipation: MonitorParticipationType | null;
  query: string;
  sortState: SortState;
}) {
  const { toast } = useToastStack();
  const [showIndex, setShowIndex] = useState(true);
  const [onlyFiltered, setOnlyFiltered] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const exportOnlyFiltered = hasActiveFilter && onlyFiltered;
  const activeRows = exportOnlyFiltered ? filteredRows : allRows;

  const subjectName =
    overview.selectedSubjectKey === "all"
      ? "全部课程"
      : (overview.subjects.find((s) => s.key === overview.selectedSubjectKey)?.name ?? "全部课程");

  const filterTag = exportOnlyFiltered
    ? activeParticipation
      ? `仅「${PARTICIPATION_LABEL[activeParticipation]}」`
      : statusFilter === "active"
        ? "仅「已学习」"
        : statusFilter === "inactive"
          ? "仅「未学习」"
          : "已筛选学生"
    : "全班学生";
  const queryTag =
    exportOnlyFiltered && query.trim() ? ` · 搜索“${query.trim()}”` : "";
  const scopeDesc = `${filterTag}${queryTag}`;

  const { summary } = overview;
  const totalActions = summary.totalExamAttempts + summary.totalPracticeAnswers;
  const accuracyStr =
    summary.overallAccuracyPct !== null ? `${summary.overallAccuracyPct}%` : "暂无";

  const safeClass =
    overview.classInfo.name.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 40) || "class";
  const safeSubject = subjectName.replace(/[^\w\u4e00-\u9fa5-]/g, "_").slice(0, 30) || "all";
  const fileBase = `${safeClass}_${safeSubject}`;

  async function handleShareImage() {
    setSharing(true);
    try {
      const canvas = createMonitorSheetCanvas({
        overview,
        subjectName,
        scopeDesc,
        rows: activeRows,
        showIndex,
        exportTimeLabel: formatDateTime(new Date().toISOString()),
      });
      const blobPromise = canvasToPngBlob(canvas);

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
      triggerDownload(blob, `${fileBase}_学情分析.png`);

      if (copied) {
        toast({ type: "success", title: "已保存学情分析图片并复制到剪贴板" });
      } else {
        toast({
          type: "info",
          title: "已保存学情分析图片",
          description: "当前浏览器环境未授予剪贴板写入权限，已为你保存图片文件。",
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
        classId: String(overview.classInfo.id),
        subject: subjectKey,
        range,
        ...(range === "custom" ? { startDate, endDate } : {}),
        sortBy: sortState.key,
        sortDir: sortState.direction,
        showIndex: showIndex ? "1" : "0",
      });

      if (exportOnlyFiltered) {
        if (activeParticipation) {
          qs.set("participation", activeParticipation);
        } else if (statusFilter !== "all") {
          qs.set("status", statusFilter);
        }
        if (query.trim()) {
          qs.set("query", query.trim());
        }
      }

      const res = await fetch(`/api/teacher/monitor/export?${qs.toString()}`);
      if (!res.ok) {
        let msg = "导出失败";
        try {
          const json = await res.json();
          if (json?.error?.message) msg = json.error.message;
        } catch {
          // ignore non-json error
        }
        throw new Error(msg);
      }

      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") ?? "";
      const m = cd.match(/filename\*=UTF-8''(.+)/);
      const filename = m ? decodeURIComponent(m[1]) : `${fileBase}_学情分析.xlsx`;
      triggerDownload(blob, filename);
      toast({ type: "success", title: "学情分析已导出（.xlsx）" });
    } catch (err) {
      toast({ type: "error", title: err instanceof Error ? err.message : "导出失败" });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="学情分析导出预览"
        description="按当前学习明细排序实时生成，支持保存分享图片或下载多工作表 Excel。"
        className={styles.dialogContent}
      >
        <div className={styles.dialogStack}>
          <div className={styles.sheetCard}>
            <div className={styles.sheetHeader}>
              <h3 className={styles.sheetTitle}>
                {overview.classInfo.name} · {subjectName} · 学生学习明细
              </h3>
              <div className={styles.sheetSummary}>
                周期：{overview.rangeInfo.label} · 名单：{scopeDesc}（{activeRows.length}/
                {summary.totalStudents} 人） · 参与率 {summary.activeRate}% · 答题{" "}
                {totalActions} 次 · 综合正确率 {accuracyStr}
              </div>
            </div>

            <ScrollArea
              className={styles.previewScroll}
              fade={12}
              label="学情分析明细预览"
            >
              <div className={styles.previewTableWrap}>
                <table className={styles.previewTable}>
                  <thead>
                    <tr>
                      {showIndex && <th>序号</th>}
                      <th>学号</th>
                      <th>姓名</th>
                      <th>参与分层</th>
                      <th>学习时长</th>
                      <th>练习 / 考试</th>
                      <th>自主刷题</th>
                      <th>最近活跃</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeRows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={showIndex ? 8 : 7}
                          className={styles.mutedCell}
                        >
                          当前筛选条件下暂无学生记录
                        </td>
                      </tr>
                    ) : (
                      activeRows.map((row, idx) => (
                        <tr key={row.studentId}>
                          {showIndex && <td className={styles.mutedCell}>{idx + 1}</td>}
                          <td>{row.studentNo}</td>
                          <td className={styles.nameCell}>{row.name}</td>
                          <td>
                            <span
                              className={styles.statusCell}
                              data-type={row.participationType}
                            >
                              {PARTICIPATION_LABEL[row.participationType]}
                            </span>
                          </td>
                          <td>{formatDuration(row.totalStudySec)}</td>
                          <td className={row.examAttemptCount > 0 ? undefined : styles.mutedCell}>
                            {row.examAttemptCount > 0
                              ? `${row.examAttemptCount} 次${row.avgExamScorePct !== null ? ` · 均分 ${row.avgExamScorePct}%` : ""}`
                              : "暂无"}
                          </td>
                          <td className={row.practiceCount > 0 ? undefined : styles.mutedCell}>
                            {row.practiceCount > 0
                              ? `${row.practiceCount} 题${row.practiceAccuracy !== null ? ` · ${row.practiceAccuracy}%` : ""}`
                              : "暂无"}
                          </td>
                          <td className={row.lastActiveAt ? undefined : styles.mutedCell}>
                            {row.lastActiveAt ? formatDateTime(row.lastActiveAt) : "暂无"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </ScrollArea>
          </div>

          <p className={styles.sheetNote}>
            下载的 Excel 分析表将同步输出「学生学习明细」与「学情汇总与时段分布」（含 KPI 环比、参与分层、24 小时时段及日趋势）两张工作表。
          </p>

          <div className={styles.footerBar}>
            <div className={styles.switchRow}>
              <Switch
                label="显示序号"
                checked={showIndex}
                onCheckedChange={setShowIndex}
              />
              {hasActiveFilter && (
                <Switch
                  label={`仅导出当前筛选（${filteredRows.length} 人）`}
                  checked={onlyFiltered}
                  onCheckedChange={setOnlyFiltered}
                />
              )}
            </div>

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
                <span>{downloading ? "下载中" : "下载学情分析"}</span>
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
