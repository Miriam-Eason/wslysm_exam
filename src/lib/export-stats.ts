// 成绩单 .xlsx 导出（使用 exceljs，避免 CSV 丢失学号前导零与公式注入）
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";
import { getExamStats, type StudentRow } from "@/lib/stats";

export type ExportSortKey =
  | "rankSort"
  | "studentNo"
  | "name"
  | "scoreSort"
  | "attemptCount"
  | "submittedLabel";

export type ExamStatsExportOptions = {
  sortBy?: ExportSortKey;
  sortDir?: "asc" | "desc";
  showRank?: boolean;
};

const FONT_FAMILY = "Microsoft YaHei";

const PALETTE = {
  titleBg: "FFF1F5F9",
  titleText: "FF0F172A",
  subtitleBg: "FFF8FAFC",
  subtitleText: "FF475569",
  sectionBg: "FFEFF6FF",
  sectionText: "FF1D4ED8",
  headerBg: "FF1E293B",
  headerText: "FFFFFFFF",
  subHeaderBg: "FFE2E8F0",
  subHeaderText: "FF334155",
  zebraBg: "FFF8FAFC",
  whiteBg: "FFFFFFFF",
  borderLight: "FFE2E8F0",
  borderStrong: "FF94A3B8",
  textMain: "FF0F172A",
  textMuted: "FF94A3B8",
  successText: "FF15803D",
  successBg: "FFF0FDF4",
  warningText: "FFB45309",
  warningBg: "FFFFFBEB",
  dangerText: "FFB91C1C",
  dangerBg: "FFFEF2F2",
} as const;

const HAIR_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: PALETTE.borderLight } },
  left: { style: "thin", color: { argb: PALETTE.borderLight } },
  bottom: { style: "thin", color: { argb: PALETTE.borderLight } },
  right: { style: "thin", color: { argb: PALETTE.borderLight } },
};

function fmtScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function formatDateTimeCN(iso: string | null): string {
  if (!iso) return "暂无";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "暂无";
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function scoreColorARGB(score: number, maxScore: number): string {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  if (ratio < 0.6) return PALETTE.dangerText;
  if (ratio < 0.8) return PALETTE.warningText;
  return PALETTE.successText;
}

function applyTitleBanner(
  ws: ExcelJS.Worksheet,
  rowNum: number,
  colSpan: number,
  text: string,
  height = 32,
) {
  ws.mergeCells(rowNum, 1, rowNum, colSpan);
  const row = ws.getRow(rowNum);
  row.height = height;
  const cell = ws.getCell(rowNum, 1);
  cell.value = text;
  cell.font = { name: FONT_FAMILY, size: 14, bold: true, color: { argb: PALETTE.titleText } };
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.titleBg } };
  cell.alignment = { vertical: "middle", horizontal: "center" };
  for (let c = 1; c <= colSpan; c += 1) {
    ws.getCell(rowNum, c).border = {
      bottom: { style: "medium", color: { argb: PALETTE.borderStrong } },
    };
  }
}

type RankedStudentExportRow = StudentRow & {
  rank: number | undefined;
  rankSort: number;
  scoreSort: number;
  submittedLabel: string;
};

function sortStudentsForExport(
  students: StudentRow[],
  submittedOrder: Map<number, number>,
  sortBy: ExportSortKey,
  sortDir: "asc" | "desc",
): RankedStudentExportRow[] {
  const enriched: RankedStudentExportRow[] = students.map((s) => {
    const rank = submittedOrder.get(s.studentId);
    return {
      ...s,
      rank,
      rankSort: rank ?? 999999,
      scoreSort: s.submitted ? (s.score ?? 0) : -1,
      submittedLabel: formatDateTimeCN(s.submittedAt),
    };
  });

  const dir = sortDir === "asc" ? 1 : -1;
  return enriched.sort((a, b) => {
    if (sortBy === "rankSort") {
      return (
        (a.rankSort - b.rankSort) * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    if (sortBy === "scoreSort") {
      return (a.scoreSort - b.scoreSort) * dir || a.rankSort - b.rankSort;
    }
    if (sortBy === "attemptCount") {
      return (a.attemptCount - b.attemptCount) * dir || a.rankSort - b.rankSort;
    }
    if (sortBy === "studentNo") {
      return (
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }) * dir ||
        a.rankSort - b.rankSort
      );
    }
    if (sortBy === "submittedLabel") {
      return a.submittedLabel.localeCompare(b.submittedLabel) * dir || a.rankSort - b.rankSort;
    }
    return a.name.localeCompare(b.name, "zh-CN") * dir || a.rankSort - b.rankSort;
  });
}

export async function buildExamStatsWorkbook(
  examId: number,
  examName: string,
  classId?: number | null,
  examType: "EXAM" | "PRACTICE" = "EXAM",
  options?: ExamStatsExportOptions,
): Promise<ExcelJS.Workbook> {
  const sortBy = options?.sortBy ?? "rankSort";
  const sortDir = options?.sortDir ?? "asc";
  const showRank = options?.showRank ?? true;

  const stats = await getExamStats(examId, classId);

  const attemptIds = stats.students
    .map((s) => s.attemptId)
    .filter((id): id is number => id !== null);

  const answerItems = attemptIds.length
    ? await prisma.answerItem.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { attemptId: true, examQuestionId: true, scoreGot: true, isCorrect: true },
      })
    : [];

  const itemByAttemptAndEq = new Map<string, { scoreGot: number; isCorrect: boolean }>();
  for (const item of answerItems) {
    itemByAttemptAndEq.set(`${item.attemptId}:${item.examQuestionId}`, {
      scoreGot: item.scoreGot,
      isCorrect: item.isCorrect,
    });
  }

  const submittedOrder = new Map<number, number>();
  stats.students
    .filter((s) => s.submitted)
    .forEach((s, idx) => submittedOrder.set(s.studentId, idx + 1));

  const sortedStudents = sortStudentsForExport(stats.students, submittedOrder, sortBy, sortDir);

  const scopeLabel = stats.selectedClassId
    ? (stats.classes.find((c) => c.id === stats.selectedClassId)?.name ?? "指定班级")
    : stats.classes.length === 1
      ? stats.classes[0]!.name
      : "全部参与班级汇总";
  const examTypeLabel = examType === "PRACTICE" ? "练习" : "考试";
  const exportTimeLabel = formatDateTimeCN(new Date().toISOString());
  const avgLabel = stats.submittedCount > 0 ? fmtScore(Number(stats.avgScore.toFixed(1))) : "-";
  const highLabel = stats.submittedCount > 0 ? fmtScore(stats.highScore) : "-";
  const lowLabel = stats.submittedCount > 0 ? fmtScore(stats.lowScore) : "-";
  const passRateLabel = stats.submittedCount > 0 ? `${Math.round(stats.passRate * 100)}%` : "-";
  const safeExamName = safeText(examName);

  const wb = new ExcelJS.Workbook();
  wb.creator = "无锡旅游商贸助学宝";
  wb.created = new Date();

  // ============================================================
  // 表 1：班级成绩总览（列结构与排序均与页面学生作答详情表单同步）
  // ============================================================
  const overviewWs = wb.addWorksheet("班级成绩总览", {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const overviewColDefs = [
    ...(showRank ? [{ key: "rank", title: "排名", width: 10, align: "center" as const }] : []),
    { key: "studentNo", title: "学号", width: 18, align: "left" as const },
    { key: "name", title: "姓名", width: 14, align: "left" as const },
    {
      key: "score",
      title: `得分（满分${fmtScore(stats.maxScore)}）`,
      width: 18,
      align: "center" as const,
    },
    { key: "attemptCount", title: "作答次数", width: 12, align: "center" as const },
    { key: "submittedAt", title: "提交时间", width: 22, align: "left" as const },
  ];
  const overviewColCount = overviewColDefs.length;
  const studentNoOverviewCol = showRank ? 2 : 1;

  overviewWs.columns = overviewColDefs.map((col) => ({ key: col.key, width: col.width }));
  overviewWs.getColumn(studentNoOverviewCol).numFmt = "@";

  applyTitleBanner(
    overviewWs,
    1,
    overviewColCount,
    `【${examTypeLabel}】${safeExamName} · 班级成绩总览`,
    32,
  );

  overviewWs.mergeCells(2, 1, 2, overviewColCount);
  const subRow1 = overviewWs.getRow(2);
  subRow1.height = 22;
  const subCell1 = overviewWs.getCell(2, 1);
  subCell1.value = `统计范围：${safeText(scopeLabel)}   |   应考：${stats.totalStudents} 人   |   已交：${stats.submittedCount} 人   |   满分：${fmtScore(stats.maxScore)} 分   |   平均分：${avgLabel}   |   及格率：${passRateLabel}   |   导出：${exportTimeLabel}`;
  subCell1.font = { name: FONT_FAMILY, size: 9, color: { argb: PALETTE.subtitleText } };
  subCell1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subtitleBg } };
  subCell1.alignment = { vertical: "middle", horizontal: "center" };

  const headerRow1 = overviewWs.getRow(3);
  headerRow1.height = 26;
  overviewColDefs.forEach((col, idx) => {
    const cell = headerRow1.getCell(idx + 1);
    cell.value = col.title;
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.headerText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
    cell.alignment = { vertical: "middle", horizontal: col.align };
    cell.border = HAIR_BORDER;
  });
  overviewWs.autoFilter = {
    from: "A3",
    to: `${String.fromCharCode(64 + overviewColCount)}3`,
  };

  sortedStudents.forEach((stu, idx) => {
    const rowNum = 4 + idx;
    const row = overviewWs.getRow(rowNum);
    row.height = 23;
    const bgArgb = idx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
    let colIdx = 1;

    if (showRank) {
      const rankCell = row.getCell(colIdx);
      rankCell.value = stu.rank !== undefined ? stu.rank : "未交";
      rankCell.font = {
        name: FONT_FAMILY,
        size: 10,
        color: { argb: stu.rank !== undefined ? PALETTE.textMain : PALETTE.textMuted },
      };
      rankCell.alignment = { vertical: "middle", horizontal: "center" };
      colIdx += 1;
    }

    const noCell = row.getCell(colIdx);
    noCell.value = safeText(String(stu.studentNo));
    noCell.numFmt = "@";
    noCell.font = { name: FONT_FAMILY, size: 10, color: { argb: PALETTE.textMain } };
    noCell.alignment = { vertical: "middle", horizontal: "left" };
    colIdx += 1;

    const nameCell = row.getCell(colIdx);
    nameCell.value = safeText(stu.name);
    nameCell.font = { name: FONT_FAMILY, size: 10, color: { argb: PALETTE.textMain } };
    nameCell.alignment = { vertical: "middle", horizontal: "left" };
    colIdx += 1;

    const scoreCell = row.getCell(colIdx);
    if (stu.submitted && stu.score !== null) {
      scoreCell.value = Number(fmtScore(stu.score));
      scoreCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: true,
        color: { argb: scoreColorARGB(stu.score, stats.maxScore) },
      };
    } else {
      scoreCell.value = "未交卷";
      scoreCell.font = {
        name: FONT_FAMILY,
        size: 10,
        italic: true,
        color: { argb: PALETTE.textMuted },
      };
    }
    scoreCell.alignment = { vertical: "middle", horizontal: "center" };
    colIdx += 1;

    const countCell = row.getCell(colIdx);
    countCell.value = stu.attemptCount;
    countCell.font = { name: FONT_FAMILY, size: 10, color: { argb: PALETTE.textMain } };
    countCell.alignment = { vertical: "middle", horizontal: "center" };
    colIdx += 1;

    const timeCell = row.getCell(colIdx);
    timeCell.value = stu.submittedLabel;
    timeCell.font = {
      name: FONT_FAMILY,
      size: 10,
      color: { argb: stu.submittedAt ? PALETTE.textMain : PALETTE.textMuted },
    };
    timeCell.alignment = { vertical: "middle", horizontal: "left" };

    for (let c = 1; c <= overviewColCount; c += 1) {
      const cell = row.getCell(c);
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgArgb } };
      cell.border = HAIR_BORDER;
    }
  });

  // ============================================================
  // 表 2：小分统计和数据汇总
  // ============================================================
  const fixedColCount = showRank ? 4 : 3;
  const studentNoDetailCol = showRank ? 2 : 1;
  const detailTotalCols = Math.max(10, fixedColCount + stats.questionStats.length);
  const detailWs = wb.addWorksheet("小分统计和数据汇总", {
    views: [{ state: "frozen", xSplit: fixedColCount, ySplit: 11 }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const fixedColDefs = [
    ...(showRank ? [{ key: "col_rank", width: 12 }] : []),
    { key: "col_no", width: 17 },
    { key: "col_name", width: 13 },
    { key: "col_total", width: 13 },
  ];
  detailWs.columns = Array.from({ length: detailTotalCols }, (_, i) => {
    if (i < fixedColDefs.length) return fixedColDefs[i]!;
    return { key: `col_${i + 1}`, width: 12 };
  });
  detailWs.getColumn(studentNoDetailCol).numFmt = "@";

  applyTitleBanner(
    detailWs,
    1,
    detailTotalCols,
    `【${examTypeLabel}】${safeExamName} · 小分统计和数据汇总`,
    30,
  );

  // 一、考试汇总信息
  detailWs.mergeCells(2, 1, 2, detailTotalCols);
  detailWs.getRow(2).height = 22;
  const sec1 = detailWs.getCell(2, 1);
  sec1.value = "一、考试汇总信息";
  sec1.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  sec1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  sec1.alignment = { vertical: "middle", horizontal: "left" };

  const kpiPairs: { label: string; value: string | number }[] = [
    { label: "统计范围", value: safeText(scopeLabel) },
    { label: "测验类型", value: examTypeLabel },
    { label: "应考人数", value: stats.totalStudents },
    { label: "已交卷", value: stats.submittedCount },
    { label: "未交卷", value: Math.max(0, stats.totalStudents - stats.submittedCount) },
    { label: "卷面满分", value: Number(fmtScore(stats.maxScore)) },
    { label: "平均分", value: stats.submittedCount > 0 ? Number(avgLabel) : "-" },
    { label: "及格率(>=60%)", value: passRateLabel },
    { label: "最高分", value: stats.submittedCount > 0 ? Number(highLabel) : "-" },
    { label: "最低分", value: stats.submittedCount > 0 ? Number(lowLabel) : "-" },
  ];

  const kpiLabelRow = detailWs.getRow(3);
  const kpiValRow = detailWs.getRow(4);
  kpiLabelRow.height = 21;
  kpiValRow.height = 23;
  kpiPairs.forEach((item, idx) => {
    const lCell = kpiLabelRow.getCell(idx + 1);
    lCell.value = item.label;
    lCell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: PALETTE.subHeaderText } };
    lCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subHeaderBg } };
    lCell.alignment = { vertical: "middle", horizontal: "center" };
    lCell.border = HAIR_BORDER;

    const vCell = kpiValRow.getCell(idx + 1);
    vCell.value = item.value;
    vCell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.textMain } };
    vCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.whiteBg } };
    vCell.alignment = { vertical: "middle", horizontal: "center" };
    vCell.border = HAIR_BORDER;
  });

  // 分数段分布条
  const bucketLabelRow = detailWs.getRow(5);
  const bucketValRow = detailWs.getRow(6);
  bucketLabelRow.height = 21;
  bucketValRow.height = 22;

  const bucketHeaders = [
    "分数段分布",
    ...stats.scoreBuckets.map((b) => `${b.range} 分段`),
  ];
  const bucketValues = [
    "人数（占比）",
    ...stats.scoreBuckets.map((b) => {
      const share = stats.submittedCount > 0 ? Math.round((b.count / stats.submittedCount) * 100) : 0;
      return `${b.count} 人 (${share}%)`;
    }),
  ];

  bucketHeaders.forEach((label, idx) => {
    const lCell = bucketLabelRow.getCell(idx + 1);
    lCell.value = label;
    lCell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: PALETTE.subHeaderText } };
    lCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subHeaderBg } };
    lCell.alignment = { vertical: "middle", horizontal: "center" };
    lCell.border = HAIR_BORDER;

    const vCell = bucketValRow.getCell(idx + 1);
    vCell.value = bucketValues[idx]!;
    vCell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.textMain } };
    vCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.zebraBg } };
    vCell.alignment = { vertical: "middle", horizontal: "center" };
    vCell.border = HAIR_BORDER;
  });

  detailWs.getRow(7).height = 10;

  // 二、学生逐题作答小分明细
  detailWs.mergeCells(8, 1, 8, detailTotalCols);
  detailWs.getRow(8).height = 22;
  const sec2 = detailWs.getCell(8, 1);
  sec2.value = "二、学生逐题作答小分明细（按每人最近一次已交答卷；绿色=满分，黄色=部分分，红色=0分）";
  sec2.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  sec2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  sec2.alignment = { vertical: "middle", horizontal: "left" };

  const matrixHeaderRow = detailWs.getRow(9);
  matrixHeaderRow.height = 32;
  const fixedHeaders = [
    ...(showRank ? ["排名"] : []),
    "学号",
    "姓名",
    `总分\n(${fmtScore(stats.maxScore)}分)`,
  ];
  fixedHeaders.forEach((title, idx) => {
    const cell = matrixHeaderRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.headerText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = HAIR_BORDER;
  });

  stats.questionStats.forEach((q, idx) => {
    const shortType = QUESTION_TYPE_LABELS[q.type as QType] ?? q.type;
    const cell = matrixHeaderRow.getCell(fixedColCount + 1 + idx);
    cell.value = `第${q.order}题\n${shortType}(${fmtScore(q.score)}分)`;
    cell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: PALETTE.headerText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = HAIR_BORDER;
  });

  // 第 10 行：各题正确率
  detailWs.mergeCells(10, 1, 10, fixedColCount - 1);
  const accRow = detailWs.getRow(10);
  accRow.height = 22;
  const accTitle = accRow.getCell(1);
  accTitle.value = "本题正确率";
  accTitle.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.subHeaderText } };
  accTitle.alignment = { vertical: "middle", horizontal: "center" };

  const accAvgCell = accRow.getCell(fixedColCount);
  accAvgCell.value = stats.submittedCount > 0 ? `均分 ${avgLabel}` : "-";
  accAvgCell.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: PALETTE.subHeaderText } };
  accAvgCell.alignment = { vertical: "middle", horizontal: "center" };

  for (let c = 1; c <= fixedColCount; c += 1) {
    accRow.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subHeaderBg } };
    accRow.getCell(c).border = HAIR_BORDER;
  }

  stats.questionStats.forEach((q, idx) => {
    const cell = accRow.getCell(fixedColCount + 1 + idx);
    cell.value = q.totalCount > 0 ? `${Math.round(q.accuracy * 100)}%` : "-";
    cell.font = {
      name: FONT_FAMILY,
      size: 9.5,
      bold: true,
      color: {
        argb:
          q.totalCount > 0
            ? scoreColorARGB(q.accuracy * 100, 100)
            : PALETTE.textMuted,
      },
    };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subHeaderBg } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = HAIR_BORDER;
  });

  // 第 11 行：答对 / 已交人数
  detailWs.mergeCells(11, 1, 11, fixedColCount - 1);
  const cntRow = detailWs.getRow(11);
  cntRow.height = 20;
  const cntTitle = cntRow.getCell(1);
  cntTitle.value = "答对 / 已交";
  cntTitle.font = { name: FONT_FAMILY, size: 9, color: { argb: PALETTE.subtitleText } };
  cntTitle.alignment = { vertical: "middle", horizontal: "center" };

  const cntSubCell = cntRow.getCell(fixedColCount);
  cntSubCell.value = `${stats.submittedCount}/${stats.totalStudents} 人`;
  cntSubCell.font = { name: FONT_FAMILY, size: 9, color: { argb: PALETTE.subtitleText } };
  cntSubCell.alignment = { vertical: "middle", horizontal: "center" };

  for (let c = 1; c <= fixedColCount; c += 1) {
    cntRow.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subtitleBg } };
    cntRow.getCell(c).border = HAIR_BORDER;
  }

  stats.questionStats.forEach((q, idx) => {
    const cell = cntRow.getCell(fixedColCount + 1 + idx);
    cell.value = q.totalCount > 0 ? `${q.correctCount}/${q.totalCount}` : "-";
    cell.font = { name: FONT_FAMILY, size: 9, color: { argb: PALETTE.subtitleText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subtitleBg } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = HAIR_BORDER;
  });

  // 第 12+ 行：每位学生的逐题作答得分
  sortedStudents.forEach((stu, sIdx) => {
    const rowNum = 12 + sIdx;
    const row = detailWs.getRow(rowNum);
    row.height = 22;
    const baseBg = sIdx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
    let colIdx = 1;

    if (showRank) {
      const rankCell = row.getCell(colIdx);
      rankCell.value = stu.rank !== undefined ? stu.rank : "未交";
      rankCell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        color: { argb: stu.rank !== undefined ? PALETTE.textMain : PALETTE.textMuted },
      };
      rankCell.alignment = { vertical: "middle", horizontal: "center" };
      colIdx += 1;
    }

    const noCell = row.getCell(colIdx);
    noCell.value = safeText(String(stu.studentNo));
    noCell.numFmt = "@";
    noCell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.textMain } };
    noCell.alignment = { vertical: "middle", horizontal: "left" };
    colIdx += 1;

    const nameCell = row.getCell(colIdx);
    nameCell.value = safeText(stu.name);
    nameCell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.textMain } };
    nameCell.alignment = { vertical: "middle", horizontal: "left" };
    colIdx += 1;

    const totalCell = row.getCell(colIdx);
    if (stu.submitted && stu.score !== null) {
      totalCell.value = Number(fmtScore(stu.score));
      totalCell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: true,
        color: { argb: scoreColorARGB(stu.score, stats.maxScore) },
      };
    } else {
      totalCell.value = "未交卷";
      totalCell.font = {
        name: FONT_FAMILY,
        size: 9,
        italic: true,
        color: { argb: PALETTE.textMuted },
      };
    }
    totalCell.alignment = { vertical: "middle", horizontal: "center" };

    for (let c = 1; c <= fixedColCount; c += 1) {
      row.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: baseBg } };
      row.getCell(c).border = HAIR_BORDER;
    }

    stats.questionStats.forEach((q, qIdx) => {
      const cell = row.getCell(fixedColCount + 1 + qIdx);
      cell.border = HAIR_BORDER;
      cell.alignment = { vertical: "middle", horizontal: "center" };

      if (!stu.submitted || stu.attemptId === null) {
        cell.value = "";
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: baseBg } };
        return;
      }

      const item = itemByAttemptAndEq.get(`${stu.attemptId}:${q.examQuestionId}`);
      const scoreGot = item?.scoreGot ?? 0;
      const isFull = item?.isCorrect || (q.score > 0 && scoreGot >= q.score);

      cell.value = Number(fmtScore(scoreGot));
      if (isFull) {
        cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.successText } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.successBg } };
      } else if (scoreGot > 0) {
        cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.warningText } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.warningBg } };
      } else {
        cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.dangerText } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.dangerBg } };
      }
    });
  });

  return wb;
}
