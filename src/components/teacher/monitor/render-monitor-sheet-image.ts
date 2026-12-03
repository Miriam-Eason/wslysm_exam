import type {
  ClassMonitorOverview,
  MonitorParticipationType,
  MonitorStudentRow,
} from "@/lib/teacher-monitor";
import { formatDateTime, formatDuration } from "./formatters";

export type MonitorSheetRow = MonitorStudentRow & {
  actionsTotal: number;
  lastActiveMs: number;
};

export type RenderMonitorSheetParams = {
  overview: ClassMonitorOverview;
  subjectName: string;
  scopeDesc: string;
  rows: MonitorSheetRow[];
  showIndex: boolean;
  exportTimeLabel: string;
};

type ColSpec = {
  key:
    | "index"
    | "studentNo"
    | "name"
    | "participation"
    | "duration"
    | "exam"
    | "practice"
    | "lastActive";
  title: string;
  width: number;
  align: "left" | "center";
};

const PARTICIPATION_LABEL: Record<MonitorParticipationType, string> = {
  both: "双线学习",
  exam_only: "仅练习/考试",
  practice_only: "仅自主刷题",
  inactive: "未学习",
};

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}...`).width > maxWidth) {
    end -= 1;
  }
  return end > 0 ? `${text.slice(0, end)}...` : "...";
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function participationColor(type: MonitorParticipationType): string {
  switch (type) {
    case "both":
      return "#15803D";
    case "exam_only":
      return "#1D4ED8";
    case "practice_only":
      return "#0369A1";
    case "inactive":
      return "#94A3B8";
  }
}

export function createMonitorSheetCanvas(
  params: RenderMonitorSheetParams,
): HTMLCanvasElement {
  const { overview, subjectName, scopeDesc, rows, showIndex, exportTimeLabel } = params;
  const cols: ColSpec[] = [
    ...(showIndex
      ? [{ key: "index" as const, title: "序号", width: 58, align: "center" as const }]
      : []),
    { key: "studentNo", title: "学号", width: 132, align: "left" },
    { key: "name", title: "姓名", width: 102, align: "left" },
    { key: "participation", title: "参与分层", width: 112, align: "center" },
    { key: "duration", title: "学习时长", width: 104, align: "center" },
    { key: "exam", title: "练习 / 考试", width: 146, align: "left" },
    { key: "practice", title: "自主刷题", width: 144, align: "left" },
    { key: "lastActive", title: "最近活跃", width: 128, align: "left" },
  ];

  const outerPad = 24;
  const cardPadX = 24;
  const cardPadTop = 24;
  const headerBannerH = 68;
  const tableHeaderH = 38;
  const rowH = 36;
  const footerH = 42;

  const tableWidth = cols.reduce((sum, c) => sum + c.width, 0);
  const cardWidth = tableWidth + cardPadX * 2;
  const cardHeight =
    cardPadTop + headerBannerH + tableHeaderH + Math.max(1, rows.length) * rowH + footerH;

  const logicalW = cardWidth + outerPad * 2;
  const logicalH = cardHeight + outerPad * 2;
  const scale = 2;

  const canvas = document.createElement("canvas");
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.scale(scale, scale);
  const fontFamily =
    '"PingFang SC", "Microsoft YaHei", "Inter", -apple-system, BlinkMacSystemFont, sans-serif';

  // 外背景
  ctx.fillStyle = "#F8FAFC";
  ctx.fillRect(0, 0, logicalW, logicalH);

  // 主卡片
  ctx.save();
  drawRoundedRect(ctx, outerPad, outerPad, cardWidth, cardHeight, 14);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#CBD5E1";
  ctx.stroke();
  ctx.restore();

  const innerX = outerPad + cardPadX;
  const titleY = outerPad + cardPadTop;
  const { summary } = overview;
  const totalActions = summary.totalExamAttempts + summary.totalPracticeAnswers;
  const accuracyStr =
    summary.overallAccuracyPct !== null ? `${summary.overallAccuracyPct}%` : "暂无";

  // 标题与摘要
  ctx.fillStyle = "#0F172A";
  ctx.font = `500 18px ${fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(
    fitText(ctx, `${overview.classInfo.name} · ${subjectName} · 学情分析`, tableWidth),
    innerX,
    titleY + 14,
  );

  const summaryLine = `周期：${overview.rangeInfo.label}  |  名单：${scopeDesc} (${rows.length}/${summary.totalStudents}人)  |  参与率 ${summary.activeRate}%  |  答题 ${totalActions} 次  |  正确率 ${accuracyStr}`;
  ctx.fillStyle = "#475569";
  ctx.font = `400 12px ${fontFamily}`;
  ctx.fillText(fitText(ctx, summaryLine, tableWidth), innerX, titleY + 42);

  // 表头
  const tableTop = titleY + headerBannerH;
  ctx.save();
  drawRoundedRect(ctx, innerX, tableTop, tableWidth, tableHeaderH, 8);
  ctx.fillStyle = "#1E293B";
  ctx.fill();
  ctx.restore();

  let colX = innerX;
  ctx.font = `500 12.5px ${fontFamily}`;
  ctx.fillStyle = "#FFFFFF";
  for (const col of cols) {
    ctx.textAlign = col.align;
    const textX = col.align === "center" ? colX + col.width / 2 : colX + 10;
    ctx.fillText(col.title, textX, tableTop + tableHeaderH / 2);
    colX += col.width;
  }

  // 数据行
  const dataTop = tableTop + tableHeaderH;
  if (rows.length === 0) {
    ctx.fillStyle = "#64748B";
    ctx.font = `400 13px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText("当前筛选条件下暂无匹配学生数据", innerX + tableWidth / 2, dataTop + rowH / 2);
  } else {
    rows.forEach((row, rIdx) => {
      const y = dataTop + rIdx * rowH;
      if (rIdx % 2 === 1) {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(innerX, y, tableWidth, rowH);
      }

      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, y + rowH - 0.5);
      ctx.lineTo(innerX + tableWidth, y + rowH - 0.5);
      ctx.stroke();

      let x = innerX;
      for (const col of cols) {
        ctx.textAlign = col.align;
        const tx = col.align === "center" ? x + col.width / 2 : x + 10;
        const ty = y + rowH / 2;

        if (col.key === "index") {
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = "#64748B";
          ctx.fillText(String(rIdx + 1), tx, ty);
        } else if (col.key === "studentNo") {
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = "#334155";
          ctx.fillText(fitText(ctx, row.studentNo, col.width - 14), tx, ty);
        } else if (col.key === "name") {
          ctx.font = `500 12.5px ${fontFamily}`;
          ctx.fillStyle = "#0F172A";
          ctx.fillText(fitText(ctx, row.name, col.width - 14), tx, ty);
        } else if (col.key === "participation") {
          ctx.font = `500 12px ${fontFamily}`;
          ctx.fillStyle = participationColor(row.participationType);
          ctx.fillText(PARTICIPATION_LABEL[row.participationType], tx, ty);
        } else if (col.key === "duration") {
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = row.totalStudySec > 0 ? "#0F172A" : "#94A3B8";
          ctx.fillText(formatDuration(row.totalStudySec), tx, ty);
        } else if (col.key === "exam") {
          const examText =
            row.examAttemptCount > 0
              ? `${row.examAttemptCount} 次${row.avgExamScorePct !== null ? ` · 均 ${row.avgExamScorePct}%` : ""}`
              : "暂无";
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = row.examAttemptCount > 0 ? "#334155" : "#94A3B8";
          ctx.fillText(fitText(ctx, examText, col.width - 14), tx, ty);
        } else if (col.key === "practice") {
          const pracText =
            row.practiceCount > 0
              ? `${row.practiceCount} 题${row.practiceAccuracy !== null ? ` · ${row.practiceAccuracy}%` : ""}`
              : "暂无";
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = row.practiceCount > 0 ? "#334155" : "#94A3B8";
          ctx.fillText(fitText(ctx, pracText, col.width - 14), tx, ty);
        } else if (col.key === "lastActive") {
          const activeText = row.lastActiveAt ? formatDateTime(row.lastActiveAt) : "暂无";
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = row.lastActiveAt ? "#334155" : "#94A3B8";
          ctx.fillText(fitText(ctx, activeText, col.width - 14), tx, ty);
        }

        x += col.width;
      }
    });
  }

  // 页脚
  const footerY = dataTop + Math.max(1, rows.length) * rowH + footerH / 2;
  ctx.fillStyle = "#94A3B8";
  ctx.font = `400 11.5px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.fillText(`导出时间：${exportTimeLabel}`, innerX, footerY);
  ctx.textAlign = "right";
  ctx.fillText("无锡旅游商贸助学宝", innerX + tableWidth, footerY);

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("生成学情分析图片失败"));
    }, "image/png");
  });
}
