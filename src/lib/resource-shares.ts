// 题库与试卷库共享权限管理公共服务端逻辑（GET / POST / PATCH / DELETE）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import {
  canManageOwnersScope,
  canManageViewers,
  canReadRole,
  cleanupRevokedBankSaves,
  cleanupRevokedPaperSaves,
  getTeacherContext,
  resolveResourceAccessRole,
} from "@/lib/teacher-access";
import {
  addShareSchema,
  removeShareSchema,
  updateShareRoleSchema,
} from "@/lib/validations/share";

export type ShareResourceKind = "bank" | "paper";

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function loadResourceWithShares(kind: ShareResourceKind, resourceId: number) {
  if (kind === "bank") {
    const bank = await prisma.questionBank.findUnique({
      where: { id: resourceId },
      select: {
        id: true,
        name: true,
        createdBy: true,
        departmentId: true,
        teacher: {
          select: {
            id: true,
            name: true,
            username: true,
            departmentId: true,
            department: { select: { name: true } },
          },
        },
        members: {
          orderBy: [{ role: "asc" }, { createdAt: "asc" }],
          select: {
            teacherId: true,
            role: true,
            createdAt: true,
            teacher: {
              select: {
                id: true,
                name: true,
                username: true,
                departmentId: true,
                department: { select: { name: true } },
              },
            },
          },
        },
        departmentShares: {
          orderBy: { createdAt: "asc" },
          select: {
            departmentId: true,
            createdAt: true,
            department: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!bank) return null;
    return { ...bank, deletedAt: null as Date | null };
  }

  const paper = await prisma.paper.findUnique({
    where: { id: resourceId },
    select: {
      id: true,
      name: true,
      createdBy: true,
      departmentId: true,
      deletedAt: true,
      teacher: {
        select: {
          id: true,
          name: true,
          username: true,
          departmentId: true,
          department: { select: { name: true } },
        },
      },
      members: {
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        select: {
          teacherId: true,
          role: true,
          createdAt: true,
          teacher: {
            select: {
              id: true,
              name: true,
              username: true,
              departmentId: true,
              department: { select: { name: true } },
            },
          },
        },
      },
      departmentShares: {
        orderBy: { createdAt: "asc" },
        select: {
          departmentId: true,
          createdAt: true,
          department: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!paper || paper.deletedAt !== null) return null;
  return paper;
}

function formatSharesPayload(
  resource: NonNullable<Awaited<ReturnType<typeof loadResourceWithShares>>>,
  myRole: ReturnType<typeof resolveResourceAccessRole>,
  myTeacherId: number,
) {
  return {
    resourceId: resource.id,
    resourceName: resource.name,
    myTeacherId,
    myRole,
    canManageViewers: canManageViewers(myRole),
    canManageOwnersScope: canManageOwnersScope(myRole),
    owner: {
      teacherId: resource.teacher.id,
      name: resource.teacher.name,
      username: resource.teacher.username,
      departmentId: resource.teacher.departmentId,
      departmentName: resource.teacher.department?.name ?? null,
    },
    members: resource.members.map((m) => ({
      teacherId: m.teacher.id,
      name: m.teacher.name,
      username: m.teacher.username,
      departmentId: m.teacher.departmentId,
      departmentName: m.teacher.department?.name ?? null,
      role: m.role,
      createdAt: m.createdAt,
    })),
    departmentShares: resource.departmentShares.map((d) => ({
      departmentId: d.department.id,
      name: d.department.name,
      createdAt: d.createdAt,
    })),
  };
}

export async function handleGetShares(kind: ShareResourceKind, idParam: string) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const resourceId = parseId(idParam);
  if (!resourceId) return fail("VALIDATION", "无效的资源 ID");

  const resource = await loadResourceWithShares(kind, resourceId);
  if (!resource) return fail("NOT_FOUND", kind === "bank" ? "题库不存在" : "试卷不存在");

  const myRole = resolveResourceAccessRole(teacher, resource);
  if (!canReadRole(myRole)) return fail("FORBIDDEN", "无权查看该资源的共享设置");

  return ok(formatSharesPayload(resource, myRole, teacher.id));
}

export async function handleAddShare(
  req: NextRequest,
  kind: ShareResourceKind,
  idParam: string,
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const resourceId = parseId(idParam);
  if (!resourceId) return fail("VALIDATION", "无效的资源 ID");

  const body = await req.json().catch(() => null);
  const parsed = addShareSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const resource = await loadResourceWithShares(kind, resourceId);
  if (!resource) return fail("NOT_FOUND", kind === "bank" ? "题库不存在" : "试卷不存在");

  const myRole = resolveResourceAccessRole(teacher, resource);
  const input = parsed.data;

  if (input.kind === "department") {
    if (!canManageOwnersScope(myRole)) {
      return fail("FORBIDDEN", "仅归属者可调整系部群组共享");
    }
    const dept = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    });
    if (!dept) return fail("NOT_FOUND", "所选系部不存在");

    if (kind === "bank") {
      await prisma.questionBankDepartmentShare.upsert({
        where: { bankId_departmentId: { bankId: resourceId, departmentId: input.departmentId } },
        update: {},
        create: { bankId: resourceId, departmentId: input.departmentId },
      });
    } else {
      await prisma.paperDepartmentShare.upsert({
        where: { paperId_departmentId: { paperId: resourceId, departmentId: input.departmentId } },
        update: {},
        create: { paperId: resourceId, departmentId: input.departmentId },
      });
    }
  } else {
    if (input.teacherId === resource.createdBy) {
      return fail("VALIDATION", "归属者已拥有全部权限，无需重复添加");
    }
    if (input.role === "MANAGER" && !canManageOwnersScope(myRole)) {
      return fail("FORBIDDEN", "仅归属者可添加管理者");
    }
    if (input.role === "VIEWER" && !canManageViewers(myRole)) {
      return fail("FORBIDDEN", "无权添加使用者");
    }

    const targetTeacher = await prisma.teacher.findUnique({
      where: { id: input.teacherId },
      select: { id: true },
    });
    if (!targetTeacher) return fail("NOT_FOUND", "所选教师不存在");

    const existingMember = resource.members.find((m) => m.teacherId === input.teacherId);
    if (existingMember?.role === "MANAGER" && !canManageOwnersScope(myRole)) {
      return fail("FORBIDDEN", "仅归属者可调整管理者权限");
    }

    if (kind === "bank") {
      await prisma.questionBankMember.upsert({
        where: { bankId_teacherId: { bankId: resourceId, teacherId: input.teacherId } },
        update: { role: input.role },
        create: { bankId: resourceId, teacherId: input.teacherId, role: input.role },
      });
    } else {
      await prisma.paperMember.upsert({
        where: { paperId_teacherId: { paperId: resourceId, teacherId: input.teacherId } },
        update: { role: input.role },
        create: { paperId: resourceId, teacherId: input.teacherId, role: input.role },
      });
    }
  }

  const fresh = await loadResourceWithShares(kind, resourceId);
  if (!fresh) return fail("NOT_FOUND", "资源不存在");
  return ok(formatSharesPayload(fresh, resolveResourceAccessRole(teacher, fresh), teacher.id));
}

export async function handleUpdateShareRole(
  req: NextRequest,
  kind: ShareResourceKind,
  idParam: string,
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const resourceId = parseId(idParam);
  if (!resourceId) return fail("VALIDATION", "无效的资源 ID");

  const body = await req.json().catch(() => null);
  const parsed = updateShareRoleSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const resource = await loadResourceWithShares(kind, resourceId);
  if (!resource) return fail("NOT_FOUND", kind === "bank" ? "题库不存在" : "试卷不存在");

  const myRole = resolveResourceAccessRole(teacher, resource);
  if (!canManageOwnersScope(myRole)) {
    return fail("FORBIDDEN", "仅归属者可变更协作者角色");
  }
  if (parsed.data.teacherId === resource.createdBy) {
    return fail("VALIDATION", "不可变更归属者角色");
  }

  const existingMember = resource.members.find((m) => m.teacherId === parsed.data.teacherId);
  if (!existingMember) {
    return fail("NOT_FOUND", "该教师不在协作成员名单中");
  }

  if (kind === "bank") {
    await prisma.questionBankMember.update({
      where: { bankId_teacherId: { bankId: resourceId, teacherId: parsed.data.teacherId } },
      data: { role: parsed.data.role },
    });
  } else {
    await prisma.paperMember.update({
      where: { paperId_teacherId: { paperId: resourceId, teacherId: parsed.data.teacherId } },
      data: { role: parsed.data.role },
    });
  }

  const fresh = await loadResourceWithShares(kind, resourceId);
  if (!fresh) return fail("NOT_FOUND", "资源不存在");
  return ok(formatSharesPayload(fresh, resolveResourceAccessRole(teacher, fresh), teacher.id));
}

export async function handleRemoveShare(
  req: NextRequest,
  kind: ShareResourceKind,
  idParam: string,
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const resourceId = parseId(idParam);
  if (!resourceId) return fail("VALIDATION", "无效的资源 ID");

  const body = await req.json().catch(() => null);
  const parsed = removeShareSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const resource = await loadResourceWithShares(kind, resourceId);
  if (!resource) return fail("NOT_FOUND", kind === "bank" ? "题库不存在" : "试卷不存在");

  const myRole = resolveResourceAccessRole(teacher, resource);
  const input = parsed.data;

  if (input.kind === "department") {
    if (!canManageOwnersScope(myRole)) {
      return fail("FORBIDDEN", "仅归属者可移除系部群组共享");
    }
    await prisma.$transaction(async (tx) => {
      if (kind === "bank") {
        await tx.questionBankDepartmentShare.deleteMany({
          where: { bankId: resourceId, departmentId: input.departmentId },
        });
        await cleanupRevokedBankSaves(tx, resourceId);
      } else {
        await tx.paperDepartmentShare.deleteMany({
          where: { paperId: resourceId, departmentId: input.departmentId },
        });
        await cleanupRevokedPaperSaves(tx, resourceId);
      }
    });
  } else {
    if (input.teacherId === resource.createdBy) {
      return fail("VALIDATION", "不可移除归属者");
    }
    const existingMember = resource.members.find((m) => m.teacherId === input.teacherId);
    if (!existingMember) {
      return fail("NOT_FOUND", "该教师不在协作成员名单中");
    }

    const isSelfLeave = input.teacherId === teacher.id;
    if (!isSelfLeave) {
      if (existingMember.role === "MANAGER" && !canManageOwnersScope(myRole)) {
        return fail("FORBIDDEN", "仅归属者可移除管理者");
      }
      if (existingMember.role === "VIEWER" && !canManageViewers(myRole)) {
        return fail("FORBIDDEN", "无权移除使用者");
      }
    }

    await prisma.$transaction(async (tx) => {
      if (kind === "bank") {
        await tx.questionBankMember.deleteMany({
          where: { bankId: resourceId, teacherId: input.teacherId },
        });
        await cleanupRevokedBankSaves(tx, resourceId);
      } else {
        await tx.paperMember.deleteMany({
          where: { paperId: resourceId, teacherId: input.teacherId },
        });
        await cleanupRevokedPaperSaves(tx, resourceId);
      }
    });
  }

  const fresh = await loadResourceWithShares(kind, resourceId);
  if (!fresh) return fail("NOT_FOUND", "资源不存在");
  const nextRole = resolveResourceAccessRole(teacher, fresh);
  if (!canReadRole(nextRole)) {
    return ok({
      resourceId,
      left: true,
    });
  }
  return ok(formatSharesPayload(fresh, nextRole, teacher.id));
}
