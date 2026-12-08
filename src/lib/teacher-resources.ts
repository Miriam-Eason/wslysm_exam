// 教师端题库与试卷库列表聚合（供 SSR 页面与列表 API 共用，保证数据结构一致）
import { prisma } from "@/lib/prisma";
import {
  buildSharedBankWhere,
  buildSharedPaperWhere,
  canChangeResourceSubject,
  canWriteRole,
  mergeAccessibleSubjects,
  resolveResourceAccessRole,
  subjectColorForName,
  type AccessibleSubjectInput,
  type ResourceAccessRole,
  type TeacherContext,
} from "@/lib/teacher-access";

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

const bankInclude = {
  subjectRef: {
    select: {
      id: true,
      name: true,
      color: true,
      departmentId: true,
      department: { select: { name: true } },
    },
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
    select: {
      id: true,
      name: true,
      color: true,
      departmentId: true,
      department: { select: { name: true } },
    },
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

function buildMergedSubjectsWithFlag(
  deptSubjects: Array<{ id: number; name: string; color: string | null; departmentId: number }>,
  deptName: string | null,
  extraSubjects: AccessibleSubjectInput[],
  teacherDeptId: number | null,
) {
  const deptInputs: AccessibleSubjectInput[] = deptSubjects.map((s) => ({
    ...s,
    departmentName: deptName,
  }));
  const merged = mergeAccessibleSubjects(deptInputs, extraSubjects);
  const deptIdBySubjectId = new Map<number, number>();
  for (const s of deptInputs) deptIdBySubjectId.set(s.id, s.departmentId);
  for (const s of extraSubjects) deptIdBySubjectId.set(s.id, s.departmentId);

  return merged.map((s) => ({
    ...s,
    isOwnDepartment:
      teacherDeptId !== null && deptIdBySubjectId.get(s.id) === teacherDeptId,
  }));
}

export async function loadTeacherBanksData(teacher: TeacherContext) {
  const sharedWhere = buildSharedBankWhere(teacher);

  const [ownRows, savedRows, sharedRows, deptSubjects, teacherDept] = await Promise.all([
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
    teacher.departmentId !== null
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true, departmentId: true },
        })
      : Promise.resolve([]),
    teacher.departmentId !== null
      ? prisma.department.findUnique({
          where: { id: teacher.departmentId },
          select: { name: true },
        })
      : Promise.resolve(null),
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

  const extraSubjects: AccessibleSubjectInput[] = [];
  for (const b of [...ownRows, ...savedRows.map((s) => s.bank), ...sharedRows]) {
    if (b.subjectRef) {
      extraSubjects.push({
        id: b.subjectRef.id,
        name: b.subjectRef.name,
        color: b.subjectRef.color,
        departmentId: b.subjectRef.departmentId,
        departmentName: b.subjectRef.department.name,
      });
    }
  }

  return {
    ownBanks: ownRows.map((b) => formatBank(b, "own", b.isPinned)),
    savedBanks: savedRows.map((s) => formatBank(s.bank, "saved", s.isPinned)),
    sharedBanks: sharedRows.map((b) => formatBank(b, "shared", false)),
    subjects: buildMergedSubjectsWithFlag(
      deptSubjects,
      teacherDept?.name ?? null,
      extraSubjects,
      teacher.departmentId,
    ),
  };
}

export async function loadTeacherPapersData(teacher: TeacherContext) {
  const sharedWhere = buildSharedPaperWhere(teacher);

  const [ownRows, savedRows, sharedRows, deptSubjects, teacherDept] = await Promise.all([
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
    teacher.departmentId !== null
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true, departmentId: true },
        })
      : Promise.resolve([]),
    teacher.departmentId !== null
      ? prisma.department.findUnique({
          where: { id: teacher.departmentId },
          select: { name: true },
        })
      : Promise.resolve(null),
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

  const extraSubjects: AccessibleSubjectInput[] = [];
  for (const p of [...ownRows, ...savedRows.map((s) => s.paper), ...sharedRows]) {
    if (p.subjectRef) {
      extraSubjects.push({
        id: p.subjectRef.id,
        name: p.subjectRef.name,
        color: p.subjectRef.color,
        departmentId: p.subjectRef.departmentId,
        departmentName: p.subjectRef.department.name,
      });
    }
  }

  return {
    ownPapers: ownRows.map((p) => formatPaper(p, "own", p.isPinned)),
    savedPapers: savedRows.map((s) => formatPaper(s.paper, "saved", s.isPinned)),
    sharedPapers: sharedRows.map((p) => formatPaper(p, "shared", false)),
    subjects: buildMergedSubjectsWithFlag(
      deptSubjects,
      teacherDept?.name ?? null,
      extraSubjects,
      teacher.departmentId,
    ),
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
        subjectRef: { select: { name: true, color: true } },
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
            subjectRef: { select: { name: true, color: true } },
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
        ownerName: b.teacher.name,
        origin: "saved" as const,
        questionCount: b._count.questions,
      };
    }),
  ];
}
