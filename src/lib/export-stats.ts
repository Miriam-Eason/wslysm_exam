// 成绩单 .xlsx 导出（使用 exceljs，避免 CSV 丢失学号前导零与公式注入）
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { getExamStats } from "@/lib/stats";

function formatDateTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("zh-CN", { hour12: false });
}

export async function buildExamStatsWorkbook(
  examId: number,
  examName: string,
  classId?: number | null,
): Promise<ExcelJS.Workbook> {
  const stats = await getExamStats(examId, classId);

  const attemptIds = stats.students
    .map((s) => s.attemptId)
    .filter((id): id is number => id !== null);

  const answerItems = attemptIds.length
    ? await prisma.answerItem.findMany({
        where: { attemptId: { in: attemptIds } },
        select: { attemptId: true, examQuestionId: true, scoreGot: true },
      })
    : [];

  const scoreByAttemptAndEq = new Map<string, number>();
  for (const item of answerItems) {
    scoreByAttemptAndEq.set(`${item.attemptId}:${item.examQuestionId}`, item.scoreGot);
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "无锡旅游商贸助考宝";
  wb.created = new Date();

  const sheetTitle = stats.selectedClassId
    ? `${stats.classes.find((c) => c.id === stats.selectedClassId)?.name ?? "班级"}成绩单`
    : "全员成绩单";

  const ws = wb.addWorksheet(sheetTitle.slice(0, 31), {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  ws.columns = [
    { header: "学号", key: "studentNo", width: 16 },
    { header: "姓名", key: "name", width: 14 },
    { header: "班级", key: "className", width: 16 },
    { header: "提交状态", key: "status", width: 12 },
    { header: "作答次数", key: "attemptCount", width: 10 },
    { header: `总分（满分${stats.maxScore}）`, key: "score", width: 16 },
    { header: "提交时间", key: "submittedAt", width: 22 },
    ...stats.questionStats.map((q) => ({
      header: `第${q.order}题(${q.score}分)`,
      key: `q_${q.examQuestionId}`,
      width: 14,
    })),
  ];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF007AFF" } };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  // 第一列学号强制文本格式，保留前导零
  ws.getColumn(1).numFmt = "@";

  for (const stu of stats.students) {
    const rowData: Record<string, string | number> = {
      studentNo: String(stu.studentNo),
      name: stu.name,
      className: stu.className ?? "",
      status: stu.submitted ? "已交卷" : "未交卷",
      attemptCount: stu.attemptCount,
      score: stu.submitted && stu.score !== null ? stu.score : "",
      submittedAt: formatDateTime(stu.submittedAt),
    };

    for (const q of stats.questionStats) {
      if (stu.attemptId !== null) {
        const val = scoreByAttemptAndEq.get(`${stu.attemptId}:${q.examQuestionId}`);
        rowData[`q_${q.examQuestionId}`] = val ?? 0;
      } else {
        rowData[`q_${q.examQuestionId}`] = "";
      }
    }

    const row = ws.addRow(rowData);
    row.getCell(1).value = String(stu.studentNo);
    row.getCell(1).numFmt = "@";
  }

  // 附带概要统计 Sheet
  const summaryWs = wb.addWorksheet("统计汇总");
  summaryWs.columns = [
    { header: "统计项", key: "label", width: 24 },
    { header: "数值", key: "value", width: 32 },
  ];
  summaryWs.addRows([
    { label: "考试名称", value: examName },
    { label: "统计范围", value: sheetTitle },
    { label: "应考人数", value: stats.totalStudents },
    { label: "已交卷人数", value: stats.submittedCount },
    { label: "满分", value: stats.maxScore },
    { label: "平均分", value: Number(stats.avgScore.toFixed(1)) },
    { label: "及格率（>=60%）", value: `${Math.round(stats.passRate * 100)}%` },
    { label: "最高分", value: stats.submittedCount ? stats.highScore : "-" },
    { label: "最低分", value: stats.submittedCount ? stats.lowScore : "-" },
  ]);

  return wb;
}
