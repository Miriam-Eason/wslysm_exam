// 考试列表（轻量摘要）与双轨新建发布（选已有试卷 / 跨库组卷 + 可选沉淀标准试卷）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createExamSchema } from "@/lib/validations/exam";
import { dedupeCandidatesAcrossBanks } from "@/lib/exam-compose";
import { loadReadableBanksQuestions } from "@/lib/compose-server";
import {
  canReadRole,
  getPaperAccessRole,
  getTeacherContext,
  resolveOrCreateSubject,
  subjectColorForName,
} from "@/lib/teacher-access";
import { formatSubjectOptions } from "@/lib/teacher-resources";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const sp = req.nextUrl.searchParams;
  const includeArchived = sp.get("includeArchived") === "1";
  const archivedOnly = sp.get("archived") === "1";

  const deletedAtFilter = includeArchived
    ? undefined
    : archivedOnly
      ? { not: null }
      : null;

  const [teacher, exams, teachingClasses] = await Promise.all([
    getTeacherContext(g.userId),
    prisma.exam.findMany({
      where: {
        createdBy: g.userId,
        ...(deletedAtFilter !== undefined ? { deletedAt: deletedAtFilter } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        subjectRef: {
          select: {
            id: true,
            name: true,
            color: true,
            departmentId: true,
            sortOrder: true,
            department: { select: { name: true } },
          },
        },
        paper: { select: { id: true, name: true } },
        _count: { select: { examQuestions: true, attempts: true } },
        classes: { include: { class: { select: { id: true, name: true } } } },
      },
    }),
    prisma.classTeacher.findMany({
      where: { teacherId: g.userId },
      select: { class: { select: { id: true, name: true } } },
      orderBy: { class: { name: "asc" } },
    }),
  ]);

  const examIds = exams.map((e) => e.id);
  const inProgressRows =
    examIds.length > 0
      ? await prisma.attempt.groupBy({
          by: ["examId"],
          where: {
            examId: { in: examIds },
            status: "IN_PROGRESS",
            student: { deletedAt: null },
          },
          _count: { _all: true },
        })
      : [];
  const inProgressMap = new Map(inProgressRows.map((r) => [r.examId, r._count._all]));

  const items = exams.map((e) => {
    const subjectName = e.subjectRef?.name ?? null;
    return {
      id: e.id,
      name: e.name,
      type: e.type,
      subjectId: e.subjectId,
      subject: subjectName,
      subjectColor: e.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      paperId: e.paperId,
      paperName: e.paper?.name ?? null,
      allowRepeat: e.allowRepeat,
      repeatLimit: e.repeatLimit,
      deadline: e.deadline,
      closedAt: e.closedAt,
      timeLimitSec: e.timeLimitSec,
      shuffleQuestions: e.shuffleQuestions,
      shuffleOptions: e.shuffleOptions,
      questionCount: e._count.examQuestions,
      attemptCount: e._count.attempts,
      inProgressCount: inProgressMap.get(e.id) ?? 0,
      classes: e.classes.map((ec) => ({ id: ec.class.id, name: ec.class.name })),
      createdAt: e.createdAt,
      deletedAt: e.deletedAt,
    };
  });

  if (sp.get("withMeta") === "1") {
    const usedSubjects = exams
      .map((e) => e.subjectRef)
      .filter((s): s is NonNullable<typeof s> => s !== null)
      .map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color,
        departmentId: s.departmentId,
        departmentName: s.department.name,
        sortOrder: s.sortOrder,
      }));
    return ok({
      exams: items,
      classes: teachingClasses.map((tc) => tc.class),
      subjects: formatSubjectOptions(usedSubjects, teacher?.departmentId ?? null, true),
    });
  }

  return ok(items);
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = createExamSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const {
    name,
    type,
    sourceType,
    paperId,
    bankId,
    bankIds: rawBankIds,
    subjectId,
    subjectName,
    allowRepeat,
    repeatLimit,
    deadline,
    timeLimitSec,
    shuffleQuestions,
    shuffleOptions,
    classIds,
    defaultScore,
    selection,
    blueprint,
    saveAsPaper,
  } = parsed.data;

  // 验证班级均在教师授课列表内
  const uniqueClassIds = [...new Set(classIds)];
  const teachingClasses = await prisma.classTeacher.findMany({
    where: { teacherId: g.userId, classId: { in: uniqueClassIds } },
  });
  if (teachingClasses.length !== uniqueClassIds.length) {
    return fail("FORBIDDEN", "包含无权限的班级");
  }

  let resolvedSubjectId: number | null = null;
  if (subjectId !== undefined || subjectName !== undefined) {
    try {
      const res = await resolveOrCreateSubject(
        teacher.departmentId,
        teacher.id,
        subjectId,
        subjectName,
        { allowAccessibleCrossDepartment: true },
      );
      resolvedSubjectId = res.subjectId;
    } catch (e) {
      if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
        return fail("NOT_FOUND", "所选科目不存在");
      }
      if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
        return fail("FORBIDDEN", "不能使用无访问权限的跨系部科目");
      }
      throw e;
    }
  }

  const mode = sourceType ?? (paperId ? "PAPER" : "BANKS");

  type SnapshotRow = {
    sourceId: number | null;
    sourceBankId: number | null;
    sourceBankName: string | null;
    score: number;
    type: "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "FILL_BLANK";
    stem: string;
    options: Prisma.InputJsonValue | typeof Prisma.DbNull;
    answer: Prisma.InputJsonValue;
    analysis: string | null;
  };

  let snapshotRows: SnapshotRow[] = [];
  let effectivePaperId: number | null = null;
  let effectiveBlueprint: Prisma.InputJsonValue | typeof Prisma.DbNull = Prisma.DbNull;

  if (mode === "PAPER") {
    const paperAccess = await getPaperAccessRole(prisma, teacher, paperId!);
    if (!paperAccess) return fail("NOT_FOUND", "标准试卷不存在");
    if (!canReadRole(paperAccess.role)) return fail("FORBIDDEN", "无权使用该试卷");

    const paper = await prisma.paper.findUnique({
      where: { id: paperId! },
      include: { questions: { orderBy: { order: "asc" } } },
    });
    if (!paper || paper.deletedAt) return fail("NOT_FOUND", "标准试卷不存在");
    if (paper.questions.length === 0) return fail("VALIDATION", "该试卷没有题目，无法发布");

    effectivePaperId = paper.id;
    if (resolvedSubjectId === null) resolvedSubjectId = paper.subjectId;
    effectiveBlueprint =
      paper.blueprint !== null ? (paper.blueprint as Prisma.InputJsonValue) : Prisma.DbNull;

    snapshotRows = paper.questions.map((q) => ({
      sourceId: q.sourceId,
      sourceBankId: q.sourceBankId,
      sourceBankName: q.sourceBankName,
      score: q.score,
      type: q.type,
      stem: q.stem,
      options: q.options !== null ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
      answer: q.answer as Prisma.InputJsonValue,
      analysis: q.analysis,
    }));
  } else {
    const bankIds = [...new Set(rawBankIds ?? (bankId ? [bankId] : []))];
    const loaded = await loadReadableBanksQuestions(teacher, bankIds);
    if (!loaded.ok) return fail(loaded.code, loaded.message);
    if (loaded.questions.length === 0) {
      return fail("VALIDATION", "所选题库没有题目，无法组卷");
    }

    const qById = new Map(loaded.questions.map((q) => [q.id, q]));
    if (selection) {
      const missing = selection.filter((s) => !qById.has(s.questionId));
      if (missing.length > 0) {
        return fail("VALIDATION", "选题包含不属于所选题库的题目", {
          missingIds: missing.map((s) => s.questionId),
        });
      }
      snapshotRows = selection.map((s) => {
        const q = qById.get(s.questionId)!;
        return {
          sourceId: q.id,
          sourceBankId: q.bankId,
          sourceBankName: q.bankName.slice(0, 191),
          score: s.score,
          type: q.type,
          stem: q.stem,
          options: q.options !== null ? (q.options as Prisma.InputJsonValue) : Prisma.DbNull,
          answer: q.answer as Prisma.InputJsonValue,
          analysis: q.analysis ?? null,
        };
      });
    } else {
      const deduped = dedupeCandidatesAcrossBanks(loaded.questions, bankIds);
      snapshotRows = deduped.map((q) => {
        const full = qById.get(q.id)!;
        return {
          sourceId: full.id,
          sourceBankId: full.bankId,
          sourceBankName: full.bankName.slice(0, 191),
          score: defaultScore,
          type: full.type,
          stem: full.stem,
          options: full.options !== null ? (full.options as Prisma.InputJsonValue) : Prisma.DbNull,
          answer: full.answer as Prisma.InputJsonValue,
          analysis: full.analysis ?? null,
        };
      });
    }

    if (resolvedSubjectId === null) {
      const counts = new Map<number, number>();
      for (const b of loaded.banks) {
        if (b.subjectId !== null) {
          counts.set(b.subjectId, (counts.get(b.subjectId) ?? 0) + 1);
        }
      }
      let bestId: number | null = null;
      let bestCount = -1;
      for (const [sid, cnt] of counts.entries()) {
        if (cnt > bestCount) {
          bestCount = cnt;
          bestId = sid;
        }
      }
      resolvedSubjectId = bestId;
    }

    if (blueprint) {
      effectiveBlueprint = {
        mode: blueprint.mode,
        bankIds: blueprint.bankIds ?? bankIds,
        rules: blueprint.rules,
      } as Prisma.InputJsonValue;
    } else {
      effectiveBlueprint = { mode: "WHOLE", bankIds, rules: [] } as Prisma.InputJsonValue;
    }
  }

  const exam = await prisma.$transaction(async (tx) => {
    let createdPaperId = effectivePaperId;

    if (mode === "BANKS" && saveAsPaper?.enabled) {
      const paper = await tx.paper.create({
        data: {
          name: (saveAsPaper.paperName?.trim() || `${name} · 标准试卷`).slice(0, 100),
          departmentId: teacher.departmentId,
          subjectId: resolvedSubjectId,
          createdBy: teacher.id,
          blueprint: effectiveBlueprint,
        },
      });
      await tx.paperQuestion.createMany({
        data: snapshotRows.map((row, idx) => ({
          paperId: paper.id,
          sourceId: row.sourceId,
          sourceBankId: row.sourceBankId,
          sourceBankName: row.sourceBankName,
          order: idx + 1,
          score: row.score,
          type: row.type,
          stem: row.stem,
          options: row.options,
          answer: row.answer,
          analysis: row.analysis,
        })),
      });
      createdPaperId = paper.id;
    }

    const created = await tx.exam.create({
      data: {
        name,
        type,
        subjectId: resolvedSubjectId,
        paperId: createdPaperId,
        allowRepeat,
        repeatLimit: allowRepeat ? (repeatLimit ?? null) : null,
        deadline: deadline ? new Date(deadline) : null,
        timeLimitSec: timeLimitSec ?? null,
        shuffleQuestions,
        shuffleOptions,
        createdBy: g.userId,
        blueprint: effectiveBlueprint,
      },
    });

    await tx.examQuestion.createMany({
      data: snapshotRows.map((row, i) => ({
        examId: created.id,
        sourceId: row.sourceId,
        sourceBankId: row.sourceBankId,
        sourceBankName: row.sourceBankName,
        order: i + 1,
        score: row.score,
        type: row.type,
        stem: row.stem,
        options: row.options,
        answer: row.answer,
        analysis: row.analysis,
      })),
    });

    await tx.examClass.createMany({
      data: uniqueClassIds.map((classId) => ({ examId: created.id, classId })),
    });

    return created;
  });

  return ok({ id: exam.id, name: exam.name, paperId: exam.paperId }, { status: 201 });
}
