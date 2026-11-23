// 教师端资源鉴权与系部/科目辅助（服务端专用）
import { prisma } from "@/lib/prisma";

export type TeacherContext = {
  id: number;
  name: string;
  isAdmin: boolean;
  departmentId: number | null;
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

export function canReadBank(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  bank: { createdBy: number; departmentId: number | null; visibility: "PRIVATE" | "DEPARTMENT" },
): boolean {
  if (bank.createdBy === teacher.id) return true;
  return (
    bank.visibility === "DEPARTMENT" &&
    teacher.departmentId !== null &&
    bank.departmentId === teacher.departmentId
  );
}

export function canWriteBank(
  teacher: Pick<TeacherContext, "id">,
  bank: { createdBy: number },
): boolean {
  return bank.createdBy === teacher.id;
}

export function canReadPaper(
  teacher: Pick<TeacherContext, "id" | "departmentId">,
  paper: {
    createdBy: number;
    departmentId: number | null;
    visibility: "PRIVATE" | "DEPARTMENT";
    deletedAt: Date | null;
  },
): boolean {
  if (paper.deletedAt !== null) return false;
  if (paper.createdBy === teacher.id) return true;
  return (
    paper.visibility === "DEPARTMENT" &&
    teacher.departmentId !== null &&
    paper.departmentId === teacher.departmentId
  );
}

export function canWritePaper(
  teacher: Pick<TeacherContext, "id">,
  paper: { createdBy: number; deletedAt: Date | null },
): boolean {
  return paper.deletedAt === null && paper.createdBy === teacher.id;
}

export type ResolvedSubject = {
  subjectId: number | null;
  subjectName: string | null;
};

/**
 * 根据 subjectId 或 subjectName 解析（或在本系部内 upsert）Subject 记录。
 * - 传入 subjectId 时校验归属当前系部（或教师未分配系部时直接校验存在）
 * - 传入 subjectName 时在本系部内按名称防重 upsert
 * - 两者皆空则返回 { subjectId: null, subjectName: null }
 */
export async function resolveOrCreateSubject(
  departmentId: number | null,
  teacherId: number,
  subjectId?: number | null,
  subjectName?: string | null,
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
      throw new Error("SUBJECT_WRONG_DEPARTMENT");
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
