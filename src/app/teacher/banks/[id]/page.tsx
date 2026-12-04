import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  QUESTION_TYPES,
  DIFFICULTIES,
  type QType,
  type Diff,
  type QuestionOption,
} from "@/lib/question";
import { compareUnitValues, normalizeChapterName } from "@/lib/course-chapters";
import {
  canChangeResourceSubject,
  canReadRole,
  canWriteRole,
  getTeacherShellMeta,
  resolveResourceAccessRole,
  subjectColorForName,
} from "@/lib/teacher-access";
import { BankDetailWorkspace } from "@/components/teacher/bank-detail/bank-detail-workspace";
import type { BankDetailQuestion } from "@/components/teacher/bank-detail/types";

export const metadata = {
  title: "题库详情 · 无锡旅游商贸助学宝",
};

const PAGE_SIZE = 20;

export default async function TeacherBankDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string;
    type?: string;
    difficulty?: string;
    unit?: string;
    knowledgePoint?: string;
    page?: string;
  }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) notFound();

  const { id } = await params;
  const bankId = Number(id);
  if (!Number.isInteger(bankId) || bankId <= 0) notFound();

  const bank = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      teacher: { select: { name: true, department: { select: { name: true } } } },
      subjectRef: { select: { name: true, color: true, departmentId: true } },
      members: {
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        select: {
          teacherId: true,
          role: true,
          teacher: { select: { name: true, department: { select: { name: true } } } },
        },
      },
      departmentShares: {
        orderBy: { createdAt: "asc" },
        select: {
          departmentId: true,
          department: { select: { name: true } },
        },
      },
    },
  });
  if (!bank) notFound();

  const accessRole = resolveResourceAccessRole(teacher, {
    createdBy: bank.createdBy,
    departmentId: bank.departmentId,
    members: bank.members,
    departmentShares: bank.departmentShares,
  });
  if (!canReadRole(accessRole)) notFound();

  const isOwner = accessRole === "OWNER";
  const canWrite = canWriteRole(accessRole);
  const canChangeSubject = canChangeResourceSubject(teacher, bank, accessRole);
  const canManageChapters =
    bank.subjectId !== null &&
    (teacher.isAdmin ||
      canWrite ||
      (teacher.departmentId !== null && bank.subjectRef?.departmentId === teacher.departmentId));

  const sp = await searchParams;
  const filterQuery = (sp.q ?? "").trim();
  const filterType = (QUESTION_TYPES as readonly string[]).includes(sp.type ?? "")
    ? (sp.type as QType)
    : "";
  const filterDifficulty = (DIFFICULTIES as readonly string[]).includes(sp.difficulty ?? "")
    ? (sp.difficulty as Diff)
    : "";
  const filterUnit = sp.unit ?? "";
  const filterKp = sp.knowledgePoint ?? "";
  const requestedPage = Math.max(1, Number(sp.page) || 1);

  const andClauses: Prisma.QuestionWhereInput[] = [];
  if (filterQuery) {
    for (const term of filterQuery.split(/\s+/).filter(Boolean)) {
      andClauses.push({
        OR: [
          { stem: { contains: term } },
          { unit: { contains: term } },
          { knowledgePoint: { contains: term } },
        ],
      });
    }
  }
  if (filterUnit === "__EMPTY__") {
    andClauses.push({ OR: [{ unit: null }, { unit: "" }] });
  } else if (filterUnit) {
    andClauses.push({ unit: filterUnit });
  }
  if (filterKp === "__EMPTY__") {
    andClauses.push({ OR: [{ knowledgePoint: null }, { knowledgePoint: "" }] });
  } else if (filterKp) {
    andClauses.push({ knowledgePoint: filterKp });
  }

  const where: Prisma.QuestionWhereInput = {
    bankId,
    ...(filterType ? { type: filterType } : {}),
    ...(filterDifficulty ? { difficulty: filterDifficulty } : {}),
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
  };

  const [
    total,
    allBankTotal,
    unitRows,
    kpRows,
    typeRows,
    difficultyRows,
    savedRecord,
    courseChapters,
  ] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.count({ where: { bankId } }),
    prisma.question.groupBy({ by: ["unit"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["knowledgePoint"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["type"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["difficulty"], where: { bankId }, _count: { _all: true } }),
    isOwner
      ? Promise.resolve(null)
      : prisma.teacherSavedBank.findUnique({
          where: { teacherId_bankId: { teacherId: teacher.id, bankId } },
        }),
    bank.subjectId !== null
      ? prisma.courseChapter.findMany({
          where: { subjectId: bank.subjectId },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { id: true, name: true, sortOrder: true },
        })
      : Promise.resolve([]),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(requestedPage, totalPages);

  const rows = await prisma.question.findMany({
    where,
    skip: (safePage - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    orderBy: { id: "desc" },
    select: {
      id: true,
      type: true,
      stem: true,
      options: true,
      answer: true,
      difficulty: true,
      analysis: true,
      textbook: true,
      unit: true,
      knowledgePoint: true,
    },
  });

  const chapterOrderMap = new Map<string, number>();
  courseChapters.forEach((ch, idx) => {
    chapterOrderMap.set(ch.name, idx);
  });

  const toBuckets = (
    list: { val: string | null; count: number }[],
    unitOrderMap?: Map<string, number>,
  ) => {
    const map = new Map<string, number>();
    for (const r of list) {
      const k = (r.val ?? "").trim();
      map.set(k, (map.get(k) ?? 0) + r.count);
    }
    return [...map.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => {
        if (unitOrderMap) {
          const ka = normalizeChapterName(a.value) ?? "";
          const kb = normalizeChapterName(b.value) ?? "";
          return compareUnitValues(ka, kb, unitOrderMap);
        }
        if (a.value === "") return 1;
        if (b.value === "") return -1;
        return a.value.localeCompare(b.value, "zh-CN");
      });
  };

  const questions: BankDetailQuestion[] = rows.map((q) => ({
    id: q.id,
    type: q.type as QType,
    stem: q.stem,
    options: (q.options as unknown as QuestionOption[] | null) ?? null,
    answer: q.answer,
    difficulty: q.difficulty as Diff,
    analysis: q.analysis,
    textbook: q.textbook,
    unit: q.unit,
    knowledgePoint: q.knowledgePoint,
  }));

  const subjectName = bank.subjectRef?.name ?? bank.subject ?? null;
  const subjectColor =
    bank.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null);

  return (
    <BankDetailWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      bank={{
        id: bank.id,
        name: bank.name,
        description: bank.description,
        allowSelfPractice: bank.allowSelfPractice,
        ownerName: bank.teacher.name,
        ownerDepartmentName: bank.teacher.department?.name ?? null,
        isOwner,
        accessRole: accessRole === "NONE" ? "DEPARTMENT" : accessRole,
        canWrite,
        canChangeSubject,
        canManageChapters,
        membersPreview: bank.members.map((m) => ({
          teacherId: m.teacherId,
          name: m.teacher.name,
          departmentName: m.teacher.department?.name ?? null,
          role: m.role,
        })),
        departmentShareNames: bank.departmentShares.map((d) => d.department.name),
        initialSaved: Boolean(savedRecord),
        subjectId: bank.subjectId,
        subjectName,
        subjectColor,
        allBankTotal,
        filteredTotal: total,
      }}
      courseChapters={courseChapters.map((ch) => ({ id: ch.id, name: ch.name }))}
      questions={questions}
      units={toBuckets(
        unitRows.map((r) => ({ val: r.unit, count: r._count._all })),
        chapterOrderMap,
      )}
      knowledgePoints={toBuckets(
        kpRows.map((r) => ({ val: r.knowledgePoint, count: r._count._all })),
      )}
      typeCounts={typeRows.map((r) => ({ value: r.type, count: r._count._all }))}
      difficultyCounts={difficultyRows.map((r) => ({ value: r.difficulty, count: r._count._all }))}
      filterQuery={filterQuery}
      filterType={filterType}
      filterDifficulty={filterDifficulty}
      filterUnit={filterUnit}
      filterKnowledgePoint={filterKp}
      page={safePage}
      totalPages={totalPages}
    />
  );
}
