// 教师端题库与试卷库列表聚合（供 SSR 页面与列表 API 共用，保证数据结构一致）
import { prisma } from "@/lib/prisma";
import {
  buildSharedBankWhere,
  buildSharedPaperWhere,
  canChangeResourceSubject,
  canWriteRole,
  resolveResourceAccessRole,
  subjectColorForName,
  type AccessibleSubjectInput,
  type ResourceAccessRole,
  type TeacherContext,
} from "@/lib/teacher-access";

export type TeacherSubjectOption = {
  id: number;
  name: string;
  rawName: string;
  departmentName: string | null;
  color: string;
  isOwnDepartment: boolean;
};

export type ResourceMemberPreview = {
  teacherId: number;
  name: string;
  departmentName: string | null;
  role: "MANAGER" | "VIEWER";
};

export type FormattedBankSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  allowSelfPractice: boolean;
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  accessRole: Exclude<ResourceAccessRole, "NONE">;
  canWrite: boolean;
  canChangeSubject: boolean;
  ownerId: number;
  ownerName: string;
  ownerDepartmentName: string | null;
  membersPreview: ResourceMemberPreview[];
  departmentShareNames: string[];
  copiedFromId: number | null;
  copiedFromTeacherName: string | null;
  questionCount: number;
  createdAt: Date;
  updatedAt: Date;
};

export type FormattedPaperSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  accessRole: Exclude<ResourceAccessRole, "NONE">;
  canWrite: boolean;
  canChangeSubject: boolean;
  ownerId: number;
  ownerName: string;
  ownerDepartmentName: string | null;
  membersPreview: ResourceMemberPreview[];
  departmentShareNames: string[];
  copiedFromId: number | null;
  copiedFromTeacherName: string | null;
  questionCount: number;
  totalScore: number;
  publishedCount: number;
  createdAt: Date;
  updatedAt: Date;
};

const subjectRefSelect = {
  id: true,
  name: true,
  color: true,
  departmentId: true,
  sortOrder: true,
  department: { select: { name: true } },
} as const;

const bankInclude = {
  subjectRef: {
    select: subjectRefSelect,
  },
  teacher: {
    select: {
      name: true,
      department: { select: { name: true } },
    },
  },
  members: {
    orderBy: [{ role: "asc" as const }, { createdAt: "asc" as const }],
    select: {
      teacherId: true,
      role: true,
      teacher: {
        select: {
          name: true,
          department: { select: { name: true } },
        },
      },
    },
  },
  departmentShares: {
    orderBy: { createdAt: "asc" as const },
    select: {
      departmentId: true,
      department: { select: { name: true } },
    },
  },
  _count: { select: { questions: true } },
};

const paperInclude = {
  subjectRef: {
    select: subjectRefSelect,
  },
  teacher: {
    select: {
      name: true,
      department: { select: { name: true } },
    },
  },
  members: {
    orderBy: [{ role: "asc" as const }, { createdAt: "asc" as const }],
    select: {
      teacherId: true,
      role: true,
      teacher: {
        select: {
          name: true,
          department: { select: { name: true } },
        },
      },
    },
  },
  departmentShares: {
    orderBy: { createdAt: "asc" as const },
    select: {
      departmentId: true,
      department: { select: { name: true } },
    },
  },
  _count: { select: { exams: true } },
};

export function formatSubjectOptions(
  items: AccessibleSubjectInput[],
  teacherDeptId: number | null,
  disambiguate = true,
): TeacherSubjectOption[] {
  const byId = new Map<number, AccessibleSubjectInput>();
  for (const s of items) {
    if (!byId.has(s.id)) byId.set(s.id, s);
  }

  const all = Array.from(byId.values()).sort((a, b) => {
    const aOwn = teacherDeptId !== null && a.departmentId === teacherDeptId ? 1 : 0;
    const bOwn = teacherDeptId !== null && b.departmentId === teacherDeptId ? 1 : 0;
    if (aOwn !== bOwn) return bOwn - aOwn;
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name, "zh-CN");
  });

  const nameCounts = new Map<string, number>();
  if (disambiguate) {
    for (const s of all) {
      nameCounts.set(s.name, (nameCounts.get(s.name) ?? 0) + 1);
    }
  }

  return all.map((s) => {
    const hasDupName = disambiguate && (nameCounts.get(s.name) ?? 0) > 1;
    const displayName =
      hasDupName && s.departmentName ? `${s.name}（${s.departmentName}）` : s.name;
    return {
      id: s.id,
      name: displayName,
      rawName: s.name,
      departmentName: s.departmentName ?? null,
      color: s.color ?? subjectColorForName(s.name),
      isOwnDepartment: teacherDeptId !== null && s.departmentId === teacherDeptId,
    };
  });
}

function toAccessibleSubjectInput(
  s: {
    id: number;
    name: string;
    color: string | null;
    departmentId: number;
    sortOrder?: number;
    department: { name: string };
  },
): AccessibleSubjectInput {
  return {
    id: s.id,
    name: s.name,
    color: s.color,
    departmentId: s.departmentId,
    departmentName: s.department.name,
    sortOrder: s.sortOrder,
  };
}

/**
 * 加载教师「实际在用科目」：
 * - 仅来自自有题库、已收藏题库、自有试卷、已收藏试卷、有效考试关联的科目
 * - ownDepartmentOnly=true 时额外包含本人创建的本系部科目，并过滤为本系部且不加系部后缀
 */
export async function loadTeacherActiveSubjects(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  options: { ownDepartmentOnly: boolean; extraSubjects?: AccessibleSubjectInput[] },
): Promise<TeacherSubjectOption[]> {
  if (options.ownDepartmentOnly && teacher.departmentId === null) {
    return [];
  }

  const sharedBankWhere = buildSharedBankWhere(teacher);
  const sharedPaperWhere = buildSharedPaperWhere(teacher);

  const [ownBanks, savedBanks, ownPapers, savedPapers, ownExams, createdDeptSubjects] =
    await Promise.all([
      prisma.questionBank.findMany({
        where: { createdBy: teacher.id, subjectId: { not: null } },
        select: { subjectRef: { select: subjectRefSelect } },
      }),
      prisma.teacherSavedBank.findMany({
        where: {
          teacherId: teacher.id,
          bank: { AND: [sharedBankWhere, { subjectId: { not: null } }] },
        },
        select: { bank: { select: { subjectRef: { select: subjectRefSelect } } } },
      }),
      prisma.paper.findMany({
        where: { createdBy: teacher.id, deletedAt: null, subjectId: { not: null } },
        select: { subjectRef: { select: subjectRefSelect } },
      }),
      prisma.teacherSavedPaper.findMany({
        where: {
          teacherId: teacher.id,
          paper: { AND: [sharedPaperWhere, { subjectId: { not: null } }] },
        },
        select: { paper: { select: { subjectRef: { select: subjectRefSelect } } } },
      }),
      prisma.exam.findMany({
        where: { createdBy: teacher.id, deletedAt: null, subjectId: { not: null } },
        select: { subjectRef: { select: subjectRefSelect } },
      }),
      options.ownDepartmentOnly && teacher.departmentId !== null
        ? prisma.subject.findMany({
            where: { departmentId: teacher.departmentId, createdBy: teacher.id },
            select: subjectRefSelect,
          })
        : Promise.resolve([]),
    ]);

  const collected: AccessibleSubjectInput[] = [];
  for (const row of ownBanks) {
    if (row.subjectRef) collected.push(toAccessibleSubjectInput(row.subjectRef));
  }
  for (const row of savedBanks) {
    if (row.bank.subjectRef) collected.push(toAccessibleSubjectInput(row.bank.subjectRef));
  }
  for (const row of ownPapers) {
    if (row.subjectRef) collected.push(toAccessibleSubjectInput(row.subjectRef));
  }
  for (const row of savedPapers) {
    if (row.paper.subjectRef) collected.push(toAccessibleSubjectInput(row.paper.subjectRef));
  }
  for (const row of ownExams) {
    if (row.subjectRef) collected.push(toAccessibleSubjectInput(row.subjectRef));
  }
  for (const s of createdDeptSubjects) {
    collected.push(toAccessibleSubjectInput(s));
  }
  if (options.extraSubjects) {
    for (const s of options.extraSubjects) {
      collected.push(s);
    }
  }

  if (options.ownDepartmentOnly) {
    const ownDeptItems = collected.filter((s) => s.departmentId === teacher.departmentId);
    return formatSubjectOptions(ownDeptItems, teacher.departmentId, false);
  }

  return formatSubjectOptions(collected, teacher.departmentId, true);
}

export async function loadTeacherBanksData(teacher: TeacherContext) {
  const sharedWhere = buildSharedBankWhere(teacher);

  const [ownRows, savedRows, sharedRows, formSubjects] = await Promise.all([
    prisma.questionBank.findMany({
      where: { createdBy: teacher.id },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: bankInclude,
    }),
    prisma.teacherSavedBank.findMany({
      where: {
        teacherId: teacher.id,
        bank: sharedWhere,
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        bank: { include: bankInclude },
      },
    }),
    prisma.questionBank.findMany({
      where: sharedWhere,
      orderBy: { updatedAt: "desc" },
      include: bankInclude,
    }),
    loadTeacherActiveSubjects(teacher, { ownDepartmentOnly: true }),
  ]);

  const savedIdSet = new Set(savedRows.map((s) => s.bankId));

  const formatBank = (
    b: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ): FormattedBankSummary => {
    const rawRole = resolveResourceAccessRole(teacher, {
      createdBy: b.createdBy,
      departmentId: b.departmentId,
      members: b.members,
      departmentShares: b.departmentShares,
    });
    const accessRole: Exclude<ResourceAccessRole, "NONE"> =
      rawRole === "NONE" ? "DEPARTMENT" : rawRole;
    const subjectName = b.subjectRef?.name ?? b.subject ?? null;

    return {
      id: b.id,
      name: b.name,
      description: b.description,
      subjectId: b.subjectId,
      subject: subjectName,
      subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      allowSelfPractice: b.allowSelfPractice,
      isPinned,
      isSaved: origin === "saved" || savedIdSet.has(b.id),
      origin,
      accessRole,
      canWrite: canWriteRole(accessRole),
      canChangeSubject: canChangeResourceSubject(teacher, b, accessRole),
      ownerId: b.createdBy,
      ownerName: b.teacher.name,
      ownerDepartmentName: b.teacher.department?.name ?? null,
      membersPreview: b.members.map((m) => ({
        teacherId: m.teacherId,
        name: m.teacher.name,
        departmentName: m.teacher.department?.name ?? null,
        role: m.role,
      })),
      departmentShareNames: b.departmentShares.map((d) => d.department.name),
      copiedFromId: b.copiedFromId,
      copiedFromTeacherName: b.copiedFromTeacherName,
      questionCount: b._count.questions,
      createdAt: b.createdAt,
      updatedAt: b.updatedAt,
    };
  };

  const usedSubjects: AccessibleSubjectInput[] = [];
  for (const b of [...ownRows, ...savedRows.map((s) => s.bank), ...sharedRows]) {
    if (b.subjectRef) {
      usedSubjects.push(toAccessibleSubjectInput(b.subjectRef));
    }
  }

  return {
    ownBanks: ownRows.map((b) => formatBank(b, "own", b.isPinned)),
    savedBanks: savedRows.map((s) => formatBank(s.bank, "saved", s.isPinned)),
    sharedBanks: sharedRows.map((b) => formatBank(b, "shared", false)),
    subjects: formatSubjectOptions(usedSubjects, teacher.departmentId, true),
    formSubjects,
  };
}

export async function loadTeacherPapersData(teacher: TeacherContext) {
  const sharedWhere = buildSharedPaperWhere(teacher);

  const [ownRows, savedRows, sharedRows] = await Promise.all([
    prisma.paper.findMany({
      where: { createdBy: teacher.id, deletedAt: null },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: paperInclude,
    }),
    prisma.teacherSavedPaper.findMany({
      where: {
        teacherId: teacher.id,
        paper: sharedWhere,
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        paper: { include: paperInclude },
      },
    }),
    prisma.paper.findMany({
      where: sharedWhere,
      orderBy: { updatedAt: "desc" },
      include: paperInclude,
    }),
  ]);

  const savedIdSet = new Set(savedRows.map((s) => s.paperId));
  const allPaperIds = Array.from(
    new Set([
      ...ownRows.map((p) => p.id),
      ...savedRows.map((s) => s.paper.id),
      ...sharedRows.map((p) => p.id),
    ]),
  );
  const paperStatsRows =
    allPaperIds.length > 0
      ? await prisma.paperQuestion.groupBy({
          by: ["paperId"],
          where: { paperId: { in: allPaperIds } },
          _count: { _all: true },
          _sum: { score: true },
        })
      : [];
  const paperStatsMap = new Map(
    paperStatsRows.map((row) => [
      row.paperId,
      {
        questionCount: row._count._all,
        totalScore: Math.round((row._sum.score ?? 0) * 100) / 100,
      },
    ]),
  );

  const formatPaper = (
    p: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ): FormattedPaperSummary => {
    const rawRole = resolveResourceAccessRole(teacher, {
      createdBy: p.createdBy,
      departmentId: p.departmentId,
      deletedAt: p.deletedAt,
      members: p.members,
      departmentShares: p.departmentShares,
    });
    const accessRole: Exclude<ResourceAccessRole, "NONE"> =
      rawRole === "NONE" ? "DEPARTMENT" : rawRole;
    const stats = paperStatsMap.get(p.id);
    const questionCount = stats?.questionCount ?? 0;
    const totalScore = stats?.totalScore ?? 0;
    const subjectName = p.subjectRef?.name ?? null;

    return {
      id: p.id,
      name: p.name,
      description: p.description,
      subjectId: p.subjectId,
      subject: subjectName,
      subjectColor: p.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      isPinned,
      isSaved: origin === "saved" || savedIdSet.has(p.id),
      origin,
      accessRole,
      canWrite: canWriteRole(accessRole),
      canChangeSubject: canChangeResourceSubject(teacher, p, accessRole),
      ownerId: p.createdBy,
      ownerName: p.teacher.name,
      ownerDepartmentName: p.teacher.department?.name ?? null,
      membersPreview: p.members.map((m) => ({
        teacherId: m.teacherId,
        name: m.teacher.name,
        departmentName: m.teacher.department?.name ?? null,
        role: m.role,
      })),
      departmentShareNames: p.departmentShares.map((d) => d.department.name),
      copiedFromId: p.copiedFromId,
      copiedFromTeacherName: p.copiedFromTeacherName,
      questionCount,
      totalScore,
      publishedCount: p._count.exams,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  };

  const usedSubjects: AccessibleSubjectInput[] = [];
  for (const p of [...ownRows, ...savedRows.map((s) => s.paper), ...sharedRows]) {
    if (p.subjectRef) {
      usedSubjects.push(toAccessibleSubjectInput(p.subjectRef));
    }
  }

  return {
    ownPapers: ownRows.map((p) => formatPaper(p, "own", p.isPinned)),
    savedPapers: savedRows.map((s) => formatPaper(s.paper, "saved", s.isPinned)),
    sharedPapers: sharedRows.map((p) => formatPaper(p, "shared", false)),
    subjects: formatSubjectOptions(usedSubjects, teacher.departmentId, true),
  };
}

/**
 * 加载教师在组卷向导中可用的题库（自有 + 已收藏且仍有读权限的共享题库）
 */
export async function loadComposerBanks(teacher: TeacherContext) {
  const sharedWhere = buildSharedBankWhere(teacher);
  const [ownBanks, savedBankRows] = await Promise.all([
    prisma.questionBank.findMany({
      where: { createdBy: teacher.id },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: {
          select: {
            name: true,
            color: true,
            department: { select: { name: true } },
          },
        },
        teacher: { select: { name: true } },
        _count: { select: { questions: true } },
      },
    }),
    prisma.teacherSavedBank.findMany({
      where: {
        teacherId: teacher.id,
        bank: sharedWhere,
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        bank: {
          include: {
            subjectRef: {
              select: {
                name: true,
                color: true,
                department: { select: { name: true } },
              },
            },
            teacher: { select: { name: true } },
            _count: { select: { questions: true } },
          },
        },
      },
    }),
  ]);

  return [
    ...ownBanks.map((b) => {
      const subjectName = b.subjectRef?.name ?? b.subject ?? null;
      return {
        id: b.id,
        name: b.name,
        subjectId: b.subjectId,
        subject: subjectName,
        subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        subjectDepartmentName: b.subjectRef?.department?.name ?? null,
        ownerName: b.teacher.name,
        origin: "own" as const,
        questionCount: b._count.questions,
      };
    }),
    ...savedBankRows.map((s) => {
      const b = s.bank;
      const subjectName = b.subjectRef?.name ?? b.subject ?? null;
      return {
        id: b.id,
        name: b.name,
        subjectId: b.subjectId,
        subject: subjectName,
        subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        subjectDepartmentName: b.subjectRef?.department?.name ?? null,
        ownerName: b.teacher.name,
        origin: "saved" as const,
        questionCount: b._count.questions,
      };
    }),
  ];
}
