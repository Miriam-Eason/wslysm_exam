// 学情分析 .xlsx 导出（使用 exceljs，避免 CSV 丢失学号前导零与公式注入）
import ExcelJS from "exceljs";
import {
  getClassMonitorOverview,
  type MonitorParticipationType,
  type MonitorStudentRow,
} from "@/lib/teacher-monitor";

export type MonitorExportSortKey =
  | "studentNo"
  | "name"
  | "participationType"
  | "totalStudySec"
  | "actionsTotal"
  | "practiceCount"
  | "lastActiveMs";

export type MonitorExportStatusFilter = "all" | "active" | "inactive";

export type MonitorExportOptions = {
  subjectKey?: string | null;
  range?: string | null;
  date?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  sortBy?: MonitorExportSortKey;
  sortDir?: "asc" | "desc";
  showIndex?: boolean;
  status?: MonitorExportStatusFilter;
  participation?: MonitorParticipationType | null;
  query?: string | null;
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
  infoText: "FF0369A1",
  accentText: "FF1D4ED8",
} as const;

const HAIR_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: PALETTE.borderLight } },
  left: { style: "thin", color: { argb: PALETTE.borderLight } },
  bottom: { style: "thin", color: { argb: PALETTE.borderLight } },
  right: { style: "thin", color: { argb: PALETTE.borderLight } },
};

const PARTICIPATION_LABEL: Record<MonitorParticipationType, string> = {
  both: "双线学习",
  exam_only: "仅练习/考试",
  practice_only: "仅自主刷题",
  inactive: "未学习",
};

function safeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function formatDurationCN(sec: number): string {
  if (sec <= 0) return "0 分钟";
  if (sec < 60) return `${sec} 秒`;
  const totalMin = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (totalMin < 60) {
    return remSec > 0 && totalMin < 10 ? `${totalMin}分${remSec}秒` : `${totalMin} 分钟`;
  }
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}小时${mins}分` : `${hours} 小时`;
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

function formatDeltaCN(delta: number | null): string {
  if (delta === null) return "暂无上期数据";
  if (delta === 0) return "0%";
  const sign = delta > 0 ? "+" : "-";
  const abs = Number.isInteger(Math.abs(delta))
    ? String(Math.abs(delta))
    : Math.abs(delta).toFixed(1);
  return `${sign}${abs}%`;
}

function participationColorARGB(type: MonitorParticipationType): string {
  switch (type) {
    case "both":
      return PALETTE.successText;
    case "exam_only":
      return PALETTE.accentText;
    case "practice_only":
      return PALETTE.infoText;
    case "inactive":
      return PALETTE.textMuted;
  }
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

type EnrichedExportRow = MonitorStudentRow & {
  actionsTotal: number;
  lastActiveMs: number;
};

function filterAndSortRows(
  students: MonitorStudentRow[],
  options: MonitorExportOptions,
): EnrichedExportRow[] {
  const status = options.status ?? "all";
  const participation = options.participation ?? null;
  const q = (options.query ?? "").trim().toLowerCase();
  const sortBy = options.sortBy ?? "totalStudySec";
  const dir = options.sortDir === "asc" ? 1 : -1;

  const filtered = students
    .filter((s) => {
      if (participation && s.participationType !== participation) return false;
      if (!participation) {
        if (status === "active" && !s.active) return false;
        if (status === "inactive" && s.active) return false;
      }
      if (q && !`${s.name} ${s.studentNo}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .map((s) => ({
      ...s,
      actionsTotal: s.examAttemptCount + s.practiceCount,
      lastActiveMs: s.lastActiveAt ? new Date(s.lastActiveAt).getTime() : 0,
    }));

  return filtered.sort((a, b) => {
    if (sortBy === "studentNo") {
      return a.studentNo.localeCompare(b.studentNo, "en", { numeric: true }) * dir;
    }
    if (sortBy === "name") {
      return (
        a.name.localeCompare(b.name, "zh-CN") * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    if (sortBy === "participationType") {
      return (
        a.participationType.localeCompare(b.participationType) * dir ||
        b.totalStudySec - a.totalStudySec
      );
    }
    if (sortBy === "actionsTotal") {
      return (a.actionsTotal - b.actionsTotal) * dir || (a.totalStudySec - b.totalStudySec) * dir;
    }
    if (sortBy === "practiceCount") {
      return (a.practiceCount - b.practiceCount) * dir || (a.totalStudySec - b.totalStudySec) * dir;
    }
    if (sortBy === "lastActiveMs") {
      return (
        (a.lastActiveMs - b.lastActiveMs) * dir ||
        a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
      );
    }
    return (
      (a.totalStudySec - b.totalStudySec) * dir ||
      a.studentNo.localeCompare(b.studentNo, "en", { numeric: true })
    );
  });
}

export async function buildMonitorAnalysisWorkbook(
  teacherId: number,
  classId: number,
  options: MonitorExportOptions,
): Promise<{
  wb: ExcelJS.Workbook;
  className: string;
  subjectName: string;
  rangeLabel: string;
} | null> {
  const overview = await getClassMonitorOverview(teacherId, classId, {
    subjectKey: options.subjectKey,
    range: options.range,
    date: options.date,
    startDate: options.startDate,
    endDate: options.endDate,
  });
  if (!overview) return null;

  const showIndex = options.showIndex ?? true;
  const rows = filterAndSortRows(overview.students, options);
  const subjectName =
    overview.selectedSubjectKey === "all"
      ? "全部课程"
      : (overview.subjects.find((s) => s.key === overview.selectedSubjectKey)?.name ?? "全部课程");

  const filterTag = options.participation
    ? `仅「${PARTICIPATION_LABEL[options.participation]}」`
    : options.status === "active"
      ? "仅「已学习」"
      : options.status === "inactive"
        ? "仅「未学习」"
        : "全班学生";
  const queryTag = options.query?.trim() ? ` · 搜索“${options.query.trim()}”` : "";
  const scopeDesc = `${filterTag}${queryTag}`;

  const exportTimeLabel = formatDateTimeCN(new Date().toISOString());
  const { summary } = overview;
  const totalActions = summary.totalExamAttempts + summary.totalPracticeAnswers;
  const accuracyLabel =
    summary.overallAccuracyPct !== null ? `${summary.overallAccuracyPct}%` : "暂无";

  const wb = new ExcelJS.Workbook();
  wb.creator = "无锡旅游商贸助学宝";
  wb.created = new Date();

  // ============================================================
  // 表 1：学生学习明细
  // ============================================================
  const detailWs = wb.addWorksheet("学生学习明细", {
    views: [{ state: "frozen", ySplit: 3 }],
    pageSetup: {
      paperSize: 9,
      orientation: "landscape",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colDefs = [
    ...(showIndex ? [{ key: "index", title: "序号", width: 9, align: "center" as const }] : []),
    { key: "studentNo", title: "学号", width: 18, align: "left" as const },
    { key: "name", title: "姓名", width: 14, align: "left" as const },
    { key: "participation", title: "参与分层", width: 16, align: "center" as const },
    { key: "duration", title: "学习时长", width: 15, align: "center" as const },
    { key: "exam", title: "练习 / 考试", width: 22, align: "left" as const },
    { key: "practice", title: "自主刷题", width: 20, align: "left" as const },
    { key: "lastActive", title: "最近活跃", width: 20, align: "left" as const },
  ];
  const colCount = colDefs.length;
  const studentNoCol = showIndex ? 2 : 1;

  detailWs.columns = colDefs.map((c) => ({ key: c.key, width: c.width }));
  detailWs.getColumn(studentNoCol).numFmt = "@";

  applyTitleBanner(
    detailWs,
    1,
    colCount,
    `${safeText(overview.classInfo.name)} · ${safeText(subjectName)} · 学生学习明细`,
    32,
  );

  detailWs.mergeCells(2, 1, 2, colCount);
  detailWs.getRow(2).height = 22;
  const subCell = detailWs.getCell(2, 1);
  subCell.value = `周期：${safeText(overview.rangeInfo.label)}   |   名单范围：${safeText(scopeDesc)}（${rows.length}/${summary.totalStudents}人）   |   参与率：${summary.activeRate}%   |   总答题：${totalActions} 次   |   综合正确率：${accuracyLabel}   |   导出：${exportTimeLabel}`;
  subCell.font = { name: FONT_FAMILY, size: 9, color: { argb: PALETTE.subtitleText } };
  subCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subtitleBg } };
  subCell.alignment = { vertical: "middle", horizontal: "center" };

  const headerRow = detailWs.getRow(3);
  headerRow.height = 26;
  colDefs.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.title;
    cell.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.headerText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
    cell.alignment = { vertical: "middle", horizontal: col.align };
    cell.border = HAIR_BORDER;
  });
  detailWs.autoFilter = {
    from: "A3",
    to: `${String.fromCharCode(64 + colCount)}3`,
  };

  if (rows.length === 0) {
    detailWs.mergeCells(4, 1, 4, colCount);
    const emptyRow = detailWs.getRow(4);
    emptyRow.height = 28;
    const emptyCell = detailWs.getCell(4, 1);
    emptyCell.value = "当前筛选条件下暂无匹配学生记录";
    emptyCell.font = { name: FONT_FAMILY, size: 10, color: { argb: PALETTE.textMuted } };
    emptyCell.alignment = { vertical: "middle", horizontal: "center" };
  } else {
    rows.forEach((stu, idx) => {
      const rowNum = 4 + idx;
      const row = detailWs.getRow(rowNum);
      row.height = 23;
      const bgArgb = idx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
      let colIdx = 1;

      if (showIndex) {
        const idxCell = row.getCell(colIdx);
        idxCell.value = idx + 1;
        idxCell.font = { name: FONT_FAMILY, size: 10, color: { argb: PALETTE.textMuted } };
        idxCell.alignment = { vertical: "middle", horizontal: "center" };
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

      const partCell = row.getCell(colIdx);
      partCell.value = PARTICIPATION_LABEL[stu.participationType];
      partCell.font = {
        name: FONT_FAMILY,
        size: 10,
        bold: stu.participationType !== "inactive",
        color: { argb: participationColorARGB(stu.participationType) },
      };
      partCell.alignment = { vertical: "middle", horizontal: "center" };
      colIdx += 1;

      const durCell = row.getCell(colIdx);
      durCell.value = formatDurationCN(stu.totalStudySec);
      durCell.font = {
        name: FONT_FAMILY,
        size: 10,
        color: { argb: stu.totalStudySec > 0 ? PALETTE.textMain : PALETTE.textMuted },
      };
      durCell.alignment = { vertical: "middle", horizontal: "center" };
      colIdx += 1;

      const examCell = row.getCell(colIdx);
      examCell.value =
        stu.examAttemptCount > 0
          ? `${stu.examAttemptCount} 次${stu.avgExamScorePct !== null ? ` · 均分 ${stu.avgExamScorePct}%` : ""}`
          : "暂无";
      examCell.font = {
        name: FONT_FAMILY,
        size: 10,
        color: { argb: stu.examAttemptCount > 0 ? PALETTE.textMain : PALETTE.textMuted },
      };
      examCell.alignment = { vertical: "middle", horizontal: "left" };
      colIdx += 1;

      const pracCell = row.getCell(colIdx);
      pracCell.value =
        stu.practiceCount > 0
          ? `${stu.practiceCount} 题${stu.practiceAccuracy !== null ? ` · 正确率 ${stu.practiceAccuracy}%` : ""}`
          : "暂无";
      pracCell.font = {
        name: FONT_FAMILY,
        size: 10,
        color: { argb: stu.practiceCount > 0 ? PALETTE.textMain : PALETTE.textMuted },
      };
      pracCell.alignment = { vertical: "middle", horizontal: "left" };
      colIdx += 1;

      const activeCell = row.getCell(colIdx);
      activeCell.value = formatDateTimeCN(stu.lastActiveAt);
      activeCell.font = {
        name: FONT_FAMILY,
        size: 10,
        color: { argb: stu.lastActiveAt ? PALETTE.textMain : PALETTE.textMuted },
      };
      activeCell.alignment = { vertical: "middle", horizontal: "left" };

      for (let c = 1; c <= colCount; c += 1) {
        const cell = row.getCell(c);
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bgArgb } };
        cell.border = HAIR_BORDER;
      }
    });
  }

  // ============================================================
  // 表 2：学情汇总与时段分布
  // ============================================================
  const summaryWs = wb.addWorksheet("学情汇总与时段分布", {
    views: [{ state: "frozen", ySplit: 2 }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const summaryCols = 6;
  summaryWs.columns = [
    { key: "c1", width: 22 },
    { key: "c2", width: 18 },
    { key: "c3", width: 18 },
    { key: "c4", width: 18 },
    { key: "c5", width: 18 },
    { key: "c6", width: 22 },
  ];

  applyTitleBanner(
    summaryWs,
    1,
    summaryCols,
    `${safeText(overview.classInfo.name)} · ${safeText(subjectName)} · 学情汇总与时段分布`,
    30,
  );

  // 一、周期核心指标汇总
  let cursor = 2;
  summaryWs.mergeCells(cursor, 1, cursor, summaryCols);
  summaryWs.getRow(cursor).height = 22;
  const s1 = summaryWs.getCell(cursor, 1);
  s1.value = `一、周期核心指标汇总（${safeText(overview.rangeInfo.label)} · ${summary.comparison.previousLabel}）`;
  s1.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  s1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  s1.alignment = { vertical: "middle", horizontal: "left" };
  cursor += 1;

  const kpiBlocks: Array<{ label: string; value: string }> = [
    { label: "班级 / 课程", value: `${safeText(overview.classInfo.name)} / ${safeText(subjectName)}` },
    { label: "参与率（环比）", value: `${summary.activeRate}%（${formatDeltaCN(summary.comparison.activeRateDeltaPct)}）` },
    { label: "活跃 / 未学人数", value: `${summary.activeStudents} / ${summary.inactiveStudents} 人` },
    { label: "总答题量（环比）", value: `${totalActions} 次（${formatDeltaCN(summary.comparison.totalActionsDeltaPct)}）` },
    { label: "累计学习时长（环比）", value: `${formatDurationCN(summary.totalStudySec)}（${formatDeltaCN(summary.comparison.totalStudySecDeltaPct)}）` },
    { label: "综合正确率（环比）", value: `${accuracyLabel}（${formatDeltaCN(summary.comparison.overallAccuracyDeltaPct)}）` },
    { label: "练习 / 考试次数", value: `${summary.totalExamAttempts} 次（已交 ${summary.totalExamSubmitted}）` },
    { label: "自主刷题题数", value: `${summary.totalPracticeAnswers} 题` },
    { label: "活跃生均时长", value: formatDurationCN(summary.avgStudySecPerActive) },
    { label: "全班生均时长", value: formatDurationCN(summary.avgStudySecPerStudent) },
    { label: "考试平均得分率", value: summary.avgExamScorePct !== null ? `${summary.avgExamScorePct}%` : "暂无" },
    {
      label: "答题高峰时段",
      value: summary.peakHour
        ? `${summary.peakHour.label}（${summary.peakHour.activeStudentCount}人）`
        : "暂无",
    },
  ];

  for (let i = 0; i < kpiBlocks.length; i += summaryCols) {
    const chunk = kpiBlocks.slice(i, i + summaryCols);
    const lRow = summaryWs.getRow(cursor);
    const vRow = summaryWs.getRow(cursor + 1);
    lRow.height = 21;
    vRow.height = 23;
    chunk.forEach((item, idx) => {
      const lc = lRow.getCell(idx + 1);
      lc.value = item.label;
      lc.font = { name: FONT_FAMILY, size: 9, bold: true, color: { argb: PALETTE.subHeaderText } };
      lc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.subHeaderBg } };
      lc.alignment = { vertical: "middle", horizontal: "center" };
      lc.border = HAIR_BORDER;

      const vc = vRow.getCell(idx + 1);
      vc.value = item.value;
      vc.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.textMain } };
      vc.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.whiteBg } };
      vc.alignment = { vertical: "middle", horizontal: "center" };
      vc.border = HAIR_BORDER;
    });
    cursor += 2;
  }

  summaryWs.getRow(cursor).height = 10;
  cursor += 1;

  // 二、参与分层分布
  summaryWs.mergeCells(cursor, 1, cursor, summaryCols);
  summaryWs.getRow(cursor).height = 22;
  const s2 = summaryWs.getCell(cursor, 1);
  s2.value = "二、班级参与分层分布";
  s2.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  s2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  s2.alignment = { vertical: "middle", horizontal: "left" };
  cursor += 1;

  const pHead = summaryWs.getRow(cursor);
  pHead.height = 23;
  ["参与分层", "人数", "全班占比", "说明", "", ""].forEach((t, idx) => {
    const cell = pHead.getCell(idx + 1);
    if (idx < 4) cell.value = t;
    cell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.headerText } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
    cell.alignment = { vertical: "middle", horizontal: idx === 3 ? "left" : "center" };
    cell.border = HAIR_BORDER;
  });
  summaryWs.mergeCells(cursor, 4, cursor, summaryCols);
  cursor += 1;

  const partDescs: Record<MonitorParticipationType, string> = {
    both: "同时完成了练习/考试与自主刷题",
    exam_only: "仅参与了教师发布的练习/考试",
    practice_only: "仅在题库中进行了自主刷题",
    inactive: "当前周期内暂无作答与刷题记录",
  };
  overview.participationBuckets.forEach((b, idx) => {
    const row = summaryWs.getRow(cursor);
    row.height = 22;
    const bg = idx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
    const pct = summary.totalStudents > 0 ? Math.round((b.count / summary.totalStudents) * 100) : 0;

    summaryWs.mergeCells(cursor, 4, cursor, summaryCols);
    row.getCell(1).value = b.label;
    row.getCell(2).value = b.count;
    row.getCell(3).value = `${pct}%`;
    row.getCell(4).value = partDescs[b.key];

    for (let c = 1; c <= summaryCols; c += 1) {
      const cell = row.getCell(c);
      cell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        color: { argb: c === 1 ? participationColorARGB(b.key) : PALETTE.textMain },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle", horizontal: c >= 4 ? "left" : "center" };
      cell.border = HAIR_BORDER;
    }
    cursor += 1;
  });

  summaryWs.getRow(cursor).height = 10;
  cursor += 1;

  // 三、0-23 时答题时段分布
  summaryWs.mergeCells(cursor, 1, cursor, summaryCols);
  summaryWs.getRow(cursor).height = 22;
  const s3 = summaryWs.getCell(cursor, 1);
  s3.value = "三、0-23 时答题时段分布（东八区）";
  s3.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  s3.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  s3.alignment = { vertical: "middle", horizontal: "left" };
  cursor += 1;

  const hHead = summaryWs.getRow(cursor);
  hHead.height = 23;
  ["时段", "活跃人数", "练习 / 考试次数", "自主刷题题数", "答题总量", "是否高峰"].forEach(
    (t, idx) => {
      const cell = hHead.getCell(idx + 1);
      cell.value = t;
      cell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.headerText } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = HAIR_BORDER;
    },
  );
  cursor += 1;

  overview.hourlyDistribution.forEach((h, idx) => {
    const row = summaryWs.getRow(cursor);
    row.height = 20;
    const bg = idx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
    const startH = String(h.hour).padStart(2, "0");
    const endH = String((h.hour + 1) % 24).padStart(2, "0");
    const total = h.examAttemptCount + h.practiceAnswerCount;
    const isPeak = summary.peakHour?.hour === h.hour;

    row.getCell(1).value = `${startH}:00-${endH}:00`;
    row.getCell(2).value = h.activeStudentCount;
    row.getCell(3).value = h.examAttemptCount;
    row.getCell(4).value = h.practiceAnswerCount;
    row.getCell(5).value = total;
    row.getCell(6).value = isPeak ? "高峰时段" : "";

    for (let c = 1; c <= summaryCols; c += 1) {
      const cell = row.getCell(c);
      cell.font = {
        name: FONT_FAMILY,
        size: 9.5,
        bold: isPeak,
        color: { argb: isPeak && c === 6 ? PALETTE.accentText : PALETTE.textMain },
      };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = HAIR_BORDER;
    }
    cursor += 1;
  });

  summaryWs.getRow(cursor).height = 10;
  cursor += 1;

  // 四、近期日趋势明细
  summaryWs.mergeCells(cursor, 1, cursor, summaryCols);
  summaryWs.getRow(cursor).height = 22;
  const s4 = summaryWs.getCell(cursor, 1);
  s4.value =
    overview.rangeInfo.range === "custom" && overview.rangeInfo.days >= 2
      ? `四、所选周期日趋势（${overview.rangeInfo.startDate} 至 ${overview.rangeInfo.endDate}）`
      : `四、近期学习日走势（近 ${overview.dailyTrend.length} 天）`;
  s4.font = { name: FONT_FAMILY, size: 10, bold: true, color: { argb: PALETTE.sectionText } };
  s4.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.sectionBg } };
  s4.alignment = { vertical: "middle", horizontal: "left" };
  cursor += 1;

  const tHead = summaryWs.getRow(cursor);
  tHead.height = 23;
  ["日期", "活跃人数", "练习 / 考试次数", "自主刷题题数", "日答题总量", "占全班活跃率"].forEach(
    (t, idx) => {
      const cell = tHead.getCell(idx + 1);
      cell.value = t;
      cell.font = { name: FONT_FAMILY, size: 9.5, bold: true, color: { argb: PALETTE.headerText } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALETTE.headerBg } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = HAIR_BORDER;
    },
  );
  cursor += 1;

  overview.dailyTrend.forEach((d, idx) => {
    const row = summaryWs.getRow(cursor);
    row.height = 20;
    const bg = idx % 2 === 1 ? PALETTE.zebraBg : PALETTE.whiteBg;
    const dayRate =
      summary.totalStudents > 0 ? Math.round((d.activeStudentCount / summary.totalStudents) * 100) : 0;

    row.getCell(1).value = d.date;
    row.getCell(2).value = d.activeStudentCount;
    row.getCell(3).value = d.examAttemptCount;
    row.getCell(4).value = d.practiceAnswerCount;
    row.getCell(5).value = d.totalActions;
    row.getCell(6).value = `${dayRate}%`;

    for (let c = 1; c <= summaryCols; c += 1) {
      const cell = row.getCell(c);
      cell.font = { name: FONT_FAMILY, size: 9.5, color: { argb: PALETTE.textMain } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: bg } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = HAIR_BORDER;
    }
    cursor += 1;
  });

  return {
    wb,
    className: overview.classInfo.name,
    subjectName,
    rangeLabel: overview.rangeInfo.label,
  };
}
