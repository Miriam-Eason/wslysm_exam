import type { ExamStats } from "@/lib/stats";

export type ScoreSheetRow = {
  studentId: number;
  studentNo: string;
  name: string;
  submitted: boolean;
  score: number | null;
  attemptCount: number;
  rankLabel: string;
  submittedLabel: string;
};

export type RenderScoreSheetParams = {
  examName: string;
  examType: "EXAM" | "PRACTICE";
  scopeLabel: string;
  stats: ExamStats;
  rows: ScoreSheetRow[];
  showRank: boolean;
  exportTimeLabel: string;
};

type ColSpec = {
  key: "rank" | "studentNo" | "name" | "score" | "attemptCount" | "submittedAt";
  title: string;
  width: number;
  align: "left" | "center";
};

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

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

export function createScoreSheetCanvas(params: RenderScoreSheetParams): HTMLCanvasElement {
  const { examName, examType, scopeLabel, stats, rows, showRank, exportTimeLabel } = params;
  const cols: ColSpec[] = [
    ...(showRank ? [{ key: "rank" as const, title: "排名", width: 72, align: "center" as const }] : []),
    { key: "studentNo", title: "学号", width: 150, align: "left" },
    { key: "name", title: "姓名", width: 120, align: "left" },
    {
      key: "score",
      title: `得分（满分${fmtScore(stats.maxScore)}）`,
      width: 148,
      align: "center",
    },
    { key: "attemptCount", title: "作答次数", width: 92, align: "center" },
    { key: "submittedAt", title: "提交时间", width: 176, align: "left" },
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
  const examTypeLabel = examType === "PRACTICE" ? "练习" : "考试";

  // 标题与副标题摘要
  ctx.fillStyle = "#0F172A";
  ctx.font = `500 18px ${fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(
    fitText(ctx, `【${examTypeLabel}】${examName} · 班级成绩总览`, tableWidth),
    innerX,
    titleY + 14,
  );

  const avgStr = stats.submittedCount > 0 ? `${fmtScore(Number(stats.avgScore.toFixed(1)))}分` : "-";
  const passStr = stats.submittedCount > 0 ? `${Math.round(stats.passRate * 100)}%` : "-";
  const summaryLine = `范围：${scopeLabel}  |  应考 ${stats.totalStudents} 人 · 已交 ${stats.submittedCount} 人  |  满分 ${fmtScore(stats.maxScore)} 分  |  平均 ${avgStr}  |  及格率 ${passStr}`;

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
    const textX = col.align === "center" ? colX + col.width / 2 : colX + 12;
    ctx.fillText(col.title, textX, tableTop + tableHeaderH / 2);
    colX += col.width;
  }

  // 数据行
  const dataTop = tableTop + tableHeaderH;
  if (rows.length === 0) {
    ctx.fillStyle = "#64748B";
    ctx.font = `400 13px ${fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText("暂无学生成绩数据", innerX + tableWidth / 2, dataTop + rowH / 2);
  } else {
    rows.forEach((row, rIdx) => {
      const y = dataTop + rIdx * rowH;
      if (rIdx % 2 === 1) {
        ctx.fillStyle = "#F8FAFC";
        ctx.fillRect(innerX, y, tableWidth, rowH);
      }

      // 底部分割线
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, y + rowH - 0.5);
      ctx.lineTo(innerX + tableWidth, y + rowH - 0.5);
      ctx.stroke();

      let x = innerX;
      for (const col of cols) {
        ctx.textAlign = col.align;
        const tx = col.align === "center" ? x + col.width / 2 : x + 12;
        const ty = y + rowH / 2;

        if (col.key === "rank") {
          ctx.font = `400 12.5px ${fontFamily}`;
          ctx.fillStyle = row.submitted ? "#0F172A" : "#94A3B8";
          ctx.fillText(row.rankLabel, tx, ty);
        } else if (col.key === "studentNo") {
          ctx.font = `400 12.5px ${fontFamily}`;
          ctx.fillStyle = "#334155";
          ctx.fillText(fitText(ctx, row.studentNo, col.width - 18), tx, ty);
        } else if (col.key === "name") {
          ctx.font = `500 12.5px ${fontFamily}`;
          ctx.fillStyle = "#0F172A";
          ctx.fillText(fitText(ctx, row.name, col.width - 18), tx, ty);
        } else if (col.key === "score") {
          if (row.submitted && row.score !== null) {
            const ratio = stats.maxScore > 0 ? row.score / stats.maxScore : 0;
            ctx.font = `500 12.5px ${fontFamily}`;
            ctx.fillStyle = ratio < 0.6 ? "#B91C1C" : ratio < 0.8 ? "#B45309" : "#15803D";
            ctx.fillText(`${fmtScore(row.score)} / ${fmtScore(stats.maxScore)}`, tx, ty);
          } else {
            ctx.font = `400 12px ${fontFamily}`;
            ctx.fillStyle = "#94A3B8";
            ctx.fillText("未交卷", tx, ty);
          }
        } else if (col.key === "attemptCount") {
          ctx.font = `400 12.5px ${fontFamily}`;
          ctx.fillStyle = "#334155";
          ctx.fillText(String(row.attemptCount), tx, ty);
        } else if (col.key === "submittedAt") {
          ctx.font = `400 12px ${fontFamily}`;
          ctx.fillStyle = row.submitted ? "#334155" : "#94A3B8";
          ctx.fillText(fitText(ctx, row.submittedLabel, col.width - 18), tx, ty);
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
  ctx.fillText("无锡旅游商贸助考宝", innerX + tableWidth, footerY);

  return canvas;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("生成成绩单图片失败"));
    }, "image/png");
  });
}
