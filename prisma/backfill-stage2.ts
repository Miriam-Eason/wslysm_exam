// Stage 2 存量数据幂等回填脚本
// 用法（务必核实目标库后执行）：
//   DEFAULT_DEPARTMENT_NAME="酒店管理系" npx tsx prisma/backfill-stage2.ts
// 特性：只补空值（NULL），可重复运行（第二次运行 0 变更），不覆盖存量 Question.contentHash。
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const CHUNK_SIZE = 1000;

function normalizeSubjectName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().replace(/\s+/g, " ");
  return normalized.length > 0 ? normalized.slice(0, 60) : null;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function main() {
  const startedAt = Date.now();
  const defaultDeptName =
    normalizeSubjectName(process.env.DEFAULT_DEPARTMENT_NAME) ?? "酒店管理系";

  // 1. 初始化默认系部
  const existingDept = await prisma.department.findUnique({
    where: { name: defaultDeptName },
    select: { id: true, name: true },
  });
  const defaultDept =
    existingDept ??
    (await prisma.department.create({
      data: { name: defaultDeptName, sortOrder: 0 },
      select: { id: true, name: true },
    }));

  // 2. 回填 Teacher.departmentId（仅处理 departmentId IS NULL）
  const teacherRes = await prisma.teacher.updateMany({
    where: { departmentId: null },
    data: { departmentId: defaultDept.id },
  });

  // 3. 回填 QuestionBank.departmentId（按创建教师所属系部，兜底默认系部）
  const teachers = await prisma.teacher.findMany({
    select: { id: true, departmentId: true },
  });
  const teacherDeptMap = new Map<number, number>(
    teachers.map((t) => [t.id, t.departmentId ?? defaultDept.id]),
  );

  const banksWithoutDept = await prisma.questionBank.findMany({
    where: { departmentId: null },
    select: { id: true, createdBy: true },
  });
  const bankIdsByDept = new Map<number, number[]>();
  for (const bank of banksWithoutDept) {
    const deptId = teacherDeptMap.get(bank.createdBy) ?? defaultDept.id;
    const list = bankIdsByDept.get(deptId) ?? [];
    list.push(bank.id);
    bankIdsByDept.set(deptId, list);
  }
  let banksDeptUpdated = 0;
  for (const [deptId, bankIds] of bankIdsByDept.entries()) {
    for (const chunk of chunkArray(bankIds, CHUNK_SIZE)) {
      const res = await prisma.questionBank.updateMany({
        where: { id: { in: chunk }, departmentId: null },
        data: { departmentId: deptId },
      });
      banksDeptUpdated += res.count;
    }
  }

  // 4. 提取并 upsert Subject 字典，回填 QuestionBank.subjectId
  const existingSubjects = await prisma.subject.findMany({
    select: { id: true, departmentId: true, name: true },
  });
  const subjectMap = new Map<string, number>();
  for (const s of existingSubjects) {
    subjectMap.set(`${s.departmentId}::${s.name}`, s.id);
  }

  const allBanks = await prisma.questionBank.findMany({
    select: { id: true, name: true, departmentId: true, subject: true, subjectId: true },
  });

  let subjectsCreated = 0;
  const bankIdsBySubjectId = new Map<number, number[]>();
  for (const bank of allBanks) {
    const subName = normalizeSubjectName(bank.subject);
    if (!subName) continue;
    const deptId = bank.departmentId ?? defaultDept.id;
    const key = `${deptId}::${subName}`;
    let subjectId = subjectMap.get(key);
    if (!subjectId) {
      const upserted = await prisma.subject.upsert({
        where: { departmentId_name: { departmentId: deptId, name: subName } },
        update: {},
        create: { departmentId: deptId, name: subName },
        select: { id: true },
      });
      subjectId = upserted.id;
      subjectMap.set(key, subjectId);
      subjectsCreated += 1;
    }
    if (bank.subjectId === null) {
      const list = bankIdsBySubjectId.get(subjectId) ?? [];
      list.push(bank.id);
      bankIdsBySubjectId.set(subjectId, list);
    }
  }

  let banksSubjectUpdated = 0;
  for (const [subjectId, bankIds] of bankIdsBySubjectId.entries()) {
    for (const chunk of chunkArray(bankIds, CHUNK_SIZE)) {
      const res = await prisma.questionBank.updateMany({
        where: { id: { in: chunk }, subjectId: null },
        data: { subjectId },
      });
      banksSubjectUpdated += res.count;
    }
  }

  // 重新加载题库最新 (id -> { name, subjectId }) 映射，供 ExamQuestion 与 Exam 溯源使用
  const updatedBanks = await prisma.questionBank.findMany({
    select: { id: true, name: true, subjectId: true },
  });
  const bankInfoMap = new Map(
    updatedBanks.map((b) => [b.id, { name: b.name.slice(0, 191), subjectId: b.subjectId }]),
  );

  // 5. 回填 ExamQuestion.sourceBankId 与 sourceBankName
  const questions = await prisma.question.findMany({
    select: { id: true, bankId: true },
  });
  const questionBankMap = new Map<number, number>(questions.map((q) => [q.id, q.bankId]));

  const eqMissingBank = await prisma.examQuestion.findMany({
    where: { sourceBankId: null, sourceId: { not: null } },
    select: { id: true, sourceId: true },
  });

  const eqIdsByBankId = new Map<number, number[]>();
  let eqUnresolvedSource = 0;
  for (const eq of eqMissingBank) {
    if (eq.sourceId === null) continue;
    const bankId = questionBankMap.get(eq.sourceId);
    if (!bankId) {
      eqUnresolvedSource += 1;
      continue;
    }
    const list = eqIdsByBankId.get(bankId) ?? [];
    list.push(eq.id);
    eqIdsByBankId.set(bankId, list);
  }

  let examQuestionsUpdated = 0;
  for (const [bankId, eqIds] of eqIdsByBankId.entries()) {
    const bankName = bankInfoMap.get(bankId)?.name ?? null;
    for (const chunk of chunkArray(eqIds, CHUNK_SIZE)) {
      const res = await prisma.examQuestion.updateMany({
        where: { id: { in: chunk }, sourceBankId: null },
        data: { sourceBankId: bankId, sourceBankName: bankName },
      });
      examQuestionsUpdated += res.count;
    }
  }

  // 6. 回填 Exam.subjectId（按命中最多的 sourceBank.subjectId 确定；全无法溯源保持 null）
  const examsWithoutSubject = await prisma.exam.findMany({
    where: { subjectId: null },
    select: { id: true },
  });

  let examsSubjectUpdated = 0;
  let examsUnresolvedSubject = 0;

  if (examsWithoutSubject.length > 0) {
    const targetExamIds = examsWithoutSubject.map((e) => e.id);
    const examQuestionsForExams = await prisma.examQuestion.findMany({
      where: { examId: { in: targetExamIds } },
      select: { examId: true, sourceId: true, sourceBankId: true },
    });

    const subjectCountsByExam = new Map<number, Map<number, number>>();
    for (const eq of examQuestionsForExams) {
      const bankId =
        eq.sourceBankId ?? (eq.sourceId !== null ? questionBankMap.get(eq.sourceId) ?? null : null);
      if (!bankId) continue;
      const subjectId = bankInfoMap.get(bankId)?.subjectId ?? null;
      if (!subjectId) continue;

      let counts = subjectCountsByExam.get(eq.examId);
      if (!counts) {
        counts = new Map<number, number>();
        subjectCountsByExam.set(eq.examId, counts);
      }
      counts.set(subjectId, (counts.get(subjectId) ?? 0) + 1);
    }

    const examIdsByChosenSubject = new Map<number, number[]>();
    for (const exam of examsWithoutSubject) {
      const counts = subjectCountsByExam.get(exam.id);
      if (!counts || counts.size === 0) {
        examsUnresolvedSubject += 1;
        continue;
      }
      let bestSubjectId: number | null = null;
      let bestCount = -1;
      for (const [subjectId, count] of counts.entries()) {
        if (count > bestCount || (count === bestCount && bestSubjectId !== null && subjectId < bestSubjectId)) {
          bestSubjectId = subjectId;
          bestCount = count;
        }
      }
      if (bestSubjectId !== null) {
        const list = examIdsByChosenSubject.get(bestSubjectId) ?? [];
        list.push(exam.id);
        examIdsByChosenSubject.set(bestSubjectId, list);
      }
    }

    for (const [subjectId, examIds] of examIdsByChosenSubject.entries()) {
      for (const chunk of chunkArray(examIds, CHUNK_SIZE)) {
        const res = await prisma.exam.updateMany({
          where: { id: { in: chunk }, subjectId: null },
          data: { subjectId },
        });
        examsSubjectUpdated += res.count;
      }
    }
  }

  const summary = {
    defaultDepartment: {
      id: defaultDept.id,
      name: defaultDept.name,
      createdNow: !existingDept,
    },
    teachersUpdated: teacherRes.count,
    banksDeptUpdated,
    subjectsCreated,
    banksSubjectUpdated,
    examQuestionsUpdated,
    examQuestionsUnresolvedSource: eqUnresolvedSource,
    examsSubjectUpdated,
    examsUnresolvedSubject,
    elapsedMs: Date.now() - startedAt,
  };

  console.log("Stage 2 backfill summary:", JSON.stringify(summary, null, 2));
}

main()
  .catch((error) => {
    console.error("Stage 2 backfill failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
