// 教师端资源鉴权、统一共享权限解析与系部/科目辅助（服务端专用）
import { cache } from "react";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type DbClient = Prisma.TransactionClient | PrismaClient;

export type TeacherContext = {
  id: number;
  name: string;
  isAdmin: boolean;
  departmentId: number | null;
};

export type TeacherShellMeta = {
  id: number;
  name: string;
  username: string;
  isAdmin: boolean;
  departmentId: number | null;
  departmentName: string | null;
};

export type ResourceMemberRoleType = "MANAGER" | "VIEWER";
export type ResourceAccessRole = "OWNER" | "MANAGER" | "VIEWER" | "DEPARTMENT" | "NONE";

export type ResourceAccessInput = {
  createdBy: number;
  departmentId: number | null;
  deletedAt?: Date | null;
  members?: Array<{ teacherId: number; role: ResourceMemberRoleType }>;
  departmentShares?: Array<{ departmentId: number }>;
};

const SUBJECT_PALETTE = [
  "#007aff",
  "#34c759",
  "#ff9500",
  "#af52de",
  "#ff2d55",
  "#5856d6",
  "#00c7be",
  "#a2845e",
] as const;

export function subjectColorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_PALETTE[hash % SUBJECT_PALETTE.length];
}

export function normalizeSubjectName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = raw.trim().replace(/\s+/g, " ");
  return normalized.length > 0 ? normalized.slice(0, 60) : null;
}

export async function getTeacherContext(teacherId: number): Promise<TeacherContext | null> {
  return prisma.teacher.findUnique({
    where: { id: teacherId },
    select: { id: true, name: true, isAdmin: true, departmentId: true },
  });
}

export const getTeacherShellMeta = cache(
  async (teacherId: number): Promise<TeacherShellMeta | null> => {
    const row = await prisma.teacher.findUnique({
      where: { id: teacherId },
      select: {
        id: true,
        name: true,
        username: true,
        isAdmin: true,
        departmentId: true,
        department: { select: { name: true } },
      },
    });
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      isAdmin: row.isAdmin,
      departmentId: row.departmentId,
      departmentName: row.department?.name ?? null,
    };
  },
);

/**
 * 解析教师对题库或试卷的权限角色：
 * OWNER > MANAGER > VIEWER > DEPARTMENT > NONE
 */
export function resolveResourceAccessRole(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  resource: ResourceAccessInput,
): ResourceAccessRole {
  if (resource.deletedAt !== undefined && resource.deletedAt !== null) {
    return "NONE";
  }
  if (resource.createdBy === teacher.id) {
    return "OWNER";
  }
  const member = resource.members?.find((m) => m.teacherId === teacher.id);
  if (member) {
    return member.role;
  }
  if (
    teacher.departmentId !== null &&
    resource.departmentShares?.some((d) => d.departmentId === teacher.departmentId)
  ) {
    return "DEPARTMENT";
  }
  return "NONE";
}

export function canReadRole(role: ResourceAccessRole): boolean {
  return role !== "NONE";
}

export function canWriteRole(role: ResourceAccessRole): boolean {
  return role === "OWNER" || role === "MANAGER";
}

export function canManageViewers(role: ResourceAccessRole): boolean {
  return role === "OWNER" || role === "MANAGER";
}

export function canManageOwnersScope(role: ResourceAccessRole): boolean {
  return role === "OWNER";
}

/**
 * 所属科目归属权校验：
 * 仅归属者或与资源同系部的管理者允许修改所属科目，外系部管理者不可更改。
 */
export function canChangeResourceSubject(
  teacher: Pick<TeacherContext, "departmentId">,
  resource: { departmentId: number | null },
  role: ResourceAccessRole,
): boolean {
  if (role === "OWNER") return true;
  if (role === "MANAGER") {
    return (
      teacher.departmentId !== null &&
      resource.departmentId !== null &&
      teacher.departmentId === resource.departmentId
    );
  }
  return false;
}

export async function getBankAccessRole(
  db: DbClient,
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  bankId: number,
) {
  const bank = await db.questionBank.findUnique({
    where: { id: bankId },
    select: {
      id: true,
      name: true,
      description: true,
      subject: true,
      subjectId: true,
      departmentId: true,
      createdBy: true,
      isPinned: true,
      allowSelfPractice: true,
      copiedFromId: true,
      copiedFromTeacherName: true,
      createdAt: true,
      updatedAt: true,
      members: {
        where: { teacherId: teacher.id },
        select: { teacherId: true, role: true },
      },
      departmentShares: teacher.departmentId !== null
        ? {
            where: { departmentId: teacher.departmentId },
            select: { departmentId: true },
          }
        : false,
    },
  });
  if (!bank) return null;
  const role = resolveResourceAccessRole(teacher, {
    createdBy: bank.createdBy,
    departmentId: bank.departmentId,
    members: bank.members,
    departmentShares: Array.isArray(bank.departmentShares) ? bank.departmentShares : [],
  });
  return { bank, role };
}

export async function getPaperAccessRole(
  db: DbClient,
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  paperId: number,
) {
  const paper = await db.paper.findUnique({
    where: { id: paperId },
    select: {
      id: true,
      name: true,
      description: true,
      subjectId: true,
      departmentId: true,
      createdBy: true,
      isPinned: true,
      blueprint: true,
      copiedFromId: true,
      copiedFromTeacherName: true,
      createdAt: true,
      updatedAt: true,
      deletedAt: true,
      members: {
        where: { teacherId: teacher.id },
        select: { teacherId: true, role: true },
      },
      departmentShares: teacher.departmentId !== null
        ? {
            where: { departmentId: teacher.departmentId },
            select: { departmentId: true },
          }
        : false,
    },
  });
  if (!paper || paper.deletedAt !== null) return null;
  const role = resolveResourceAccessRole(teacher, {
    createdBy: paper.createdBy,
    departmentId: paper.departmentId,
    deletedAt: paper.deletedAt,
    members: paper.members,
    departmentShares: Array.isArray(paper.departmentShares) ? paper.departmentShares : [],
  });
  return { paper, role };
}

export function buildSharedBankWhere(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
): Prisma.QuestionBankWhereInput {
  return {
    createdBy: { not: teacher.id },
    OR: [
      { members: { some: { teacherId: teacher.id } } },
      ...(teacher.departmentId !== null
        ? [{ departmentShares: { some: { departmentId: teacher.departmentId } } }]
        : []),
    ],
  };
}

export function buildReadableBankWhere(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
): Prisma.QuestionBankWhereInput {
  return {
    OR: [
      { createdBy: teacher.id },
      { members: { some: { teacherId: teacher.id } } },
      ...(teacher.departmentId !== null
        ? [{ departmentShares: { some: { departmentId: teacher.departmentId } } }]
        : []),
    ],
  };
}

export function buildSharedPaperWhere(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
): Prisma.PaperWhereInput {
  return {
    deletedAt: null,
    createdBy: { not: teacher.id },
    OR: [
      { members: { some: { teacherId: teacher.id } } },
      ...(teacher.departmentId !== null
        ? [{ departmentShares: { some: { departmentId: teacher.departmentId } } }]
        : []),
    ],
  };
}

export function buildReadablePaperWhere(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
): Prisma.PaperWhereInput {
  return {
    deletedAt: null,
    OR: [
      { createdBy: teacher.id },
      { members: { some: { teacherId: teacher.id } } },
      ...(teacher.departmentId !== null
        ? [{ departmentShares: { some: { departmentId: teacher.departmentId } } }]
        : []),
    ],
  };
}

/**
 * 清理失去读权限教师的题库收藏引用
 */
export async function cleanupRevokedBankSaves(tx: Prisma.TransactionClient, bankId: number) {
  const bank = await tx.questionBank.findUnique({
    where: { id: bankId },
    select: {
      createdBy: true,
      members: { select: { teacherId: true } },
      departmentShares: { select: { departmentId: true } },
    },
  });
  if (!bank) return;

  const memberIdSet = new Set(bank.members.map((m) => m.teacherId));
  const sharedDeptSet = new Set(bank.departmentShares.map((d) => d.departmentId));
  const savedRows = await tx.teacherSavedBank.findMany({
    where: { bankId },
    select: { teacherId: true, teacher: { select: { departmentId: true } } },
  });

  const toDelete = savedRows
    .filter((row) => {
      if (row.teacherId === bank.createdBy) return true;
      if (memberIdSet.has(row.teacherId)) return false;
      if (row.teacher.departmentId !== null && sharedDeptSet.has(row.teacher.departmentId)) {
        return false;
      }
      return true;
    })
    .map((row) => row.teacherId);

  if (toDelete.length > 0) {
    await tx.teacherSavedBank.deleteMany({
      where: { bankId, teacherId: { in: toDelete } },
    });
  }
}

/**
 * 清理失去读权限教师的试卷收藏引用
 */
export async function cleanupRevokedPaperSaves(tx: Prisma.TransactionClient, paperId: number) {
  const paper = await tx.paper.findUnique({
    where: { id: paperId },
    select: {
      createdBy: true,
      deletedAt: true,
      members: { select: { teacherId: true } },
      departmentShares: { select: { departmentId: true } },
    },
  });
  if (!paper) return;
  if (paper.deletedAt !== null) {
    await tx.teacherSavedPaper.deleteMany({ where: { paperId } });
    return;
  }

  const memberIdSet = new Set(paper.members.map((m) => m.teacherId));
  const sharedDeptSet = new Set(paper.departmentShares.map((d) => d.departmentId));
  const savedRows = await tx.teacherSavedPaper.findMany({
    where: { paperId },
    select: { teacherId: true, teacher: { select: { departmentId: true } } },
  });

  const toDelete = savedRows
    .filter((row) => {
      if (row.teacherId === paper.createdBy) return true;
      if (memberIdSet.has(row.teacherId)) return false;
      if (row.teacher.departmentId !== null && sharedDeptSet.has(row.teacher.departmentId)) {
        return false;
      }
      return true;
    })
    .map((row) => row.teacherId);

  if (toDelete.length > 0) {
    await tx.teacherSavedPaper.deleteMany({
      where: { paperId, teacherId: { in: toDelete } },
    });
  }
}

export type AccessibleSubjectInput = {
  id: number;
  name: string;
  color: string | null;
  departmentId: number;
  departmentName?: string | null;
  sortOrder?: number;
};

/**
 * 合并教师本系部科目与可访问跨系部资源引用的科目；若跨系部存在同名科目，附带系部名消歧。
 */
export function mergeAccessibleSubjects(
  deptSubjects: AccessibleSubjectInput[],
  extraSubjects: AccessibleSubjectInput[],
): Array<{
  id: number;
  name: string;
  rawName: string;
  departmentName: string | null;
  color: string;
}> {
  const byId = new Map<number, AccessibleSubjectInput>();
  for (const s of deptSubjects) byId.set(s.id, s);
  for (const s of extraSubjects) {
    if (!byId.has(s.id)) byId.set(s.id, s);
  }

  const all = Array.from(byId.values());
  const nameCounts = new Map<string, number>();
  for (const s of all) {
    nameCounts.set(s.name, (nameCounts.get(s.name) ?? 0) + 1);
  }

  return all.map((s) => {
    const hasDupName = (nameCounts.get(s.name) ?? 0) > 1;
    const displayName =
      hasDupName && s.departmentName ? `${s.name}（${s.departmentName}）` : s.name;
    return {
      id: s.id,
      name: displayName,
      rawName: s.name,
      departmentName: s.departmentName ?? null,
      color: s.color ?? subjectColorForName(s.name),
    };
  });
}

/**
 * 校验教师是否可复用指定科目：本系部科目直接允许，跨系部科目需至少关联一个可读题库/试卷或自有考试。
 */
export async function canTeacherReuseSubject(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  subjectId: number,
): Promise<boolean> {
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    select: { id: true, departmentId: true },
  });
  if (!subject) return false;
  if (teacher.departmentId !== null && subject.departmentId === teacher.departmentId) {
    return true;
  }

  const [bank, paper, exam] = await Promise.all([
    prisma.questionBank.findFirst({
      where: {
        subjectId,
        ...buildReadableBankWhere(teacher),
      },
      select: { id: true },
    }),
    prisma.paper.findFirst({
      where: {
        subjectId,
        ...buildReadablePaperWhere(teacher),
      },
      select: { id: true },
    }),
    prisma.exam.findFirst({
      where: { subjectId, createdBy: teacher.id },
      select: { id: true },
    }),
  ]);

  return Boolean(bank || paper || exam);
}

export type ResolvedSubject = {
  subjectId: number | null;
  subjectName: string | null;
};

/**
 * 根据 subjectId 或 subjectName 解析（或在本系部内 upsert）Subject 记录。
 * - 传入 subjectId 时默认校验归属指定系部；若开启 allowAccessibleCrossDepartment，则允许复用教师有读权限的跨系部资源所属科目
 * - 传入 subjectName 时在指定系部内按名称防重 upsert
 * - 两者皆空则返回 { subjectId: null, subjectName: null }
 */
export async function resolveOrCreateSubject(
  departmentId: number | null,
  teacherId: number,
  subjectId?: number | null,
  subjectName?: string | null,
  options?: { allowAccessibleCrossDepartment?: boolean },
): Promise<ResolvedSubject> {
  if (subjectId != null) {
    const existing = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true, name: true, departmentId: true },
    });
    if (!existing) {
      throw new Error("SUBJECT_NOT_FOUND");
    }
    if (departmentId !== null && existing.departmentId !== departmentId) {
      if (options?.allowAccessibleCrossDepartment) {
        const allowed = await canTeacherReuseSubject(
          { id: teacherId, departmentId },
          existing.id,
        );
        if (!allowed) {
          throw new Error("SUBJECT_WRONG_DEPARTMENT");
        }
      } else {
        throw new Error("SUBJECT_WRONG_DEPARTMENT");
      }
    }
    return { subjectId: existing.id, subjectName: existing.name };
  }

  const normalized = normalizeSubjectName(subjectName);
  if (!normalized) {
    return { subjectId: null, subjectName: null };
  }

  if (departmentId === null) {
    // 若教师尚未分配系部，仅保留字符串过渡，无法挂到系部 Subject 字典
    return { subjectId: null, subjectName: normalized };
  }

  const subject = await prisma.subject.upsert({
    where: { departmentId_name: { departmentId, name: normalized } },
    update: {},
    create: {
      departmentId,
      name: normalized,
      color: subjectColorForName(normalized),
      createdBy: teacherId,
    },
    select: { id: true, name: true },
  });

  return { subjectId: subject.id, subjectName: subject.name };
}
