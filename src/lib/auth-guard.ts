// 服务端二次鉴权（PRD §9 line113：鉴权在 middleware + handler 内双重校验）。
// proxy.ts 是第一道路由网关；此处为受保护页面/接口提供第二道防线，
// 即便未来 proxy matcher 漂移也不会裸奔。
import { cache } from "react";
import { redirect } from "next/navigation";
import type { NextResponse } from "next/server";
import type { Session } from "next-auth";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { fail } from "@/lib/api";
import type { Role } from "@/lib/validations/auth";

function buildLoginRedirect(role: Role, forceSignIn = false): string {
  if (role === "admin") {
    return forceSignIn ? "/superadmin?forceSignIn=1" : "/superadmin";
  }
  const base = role === "teacher" ? "/?role=teacher" : "/?role=student";
  return forceSignIn ? `${base}&forceSignIn=1` : base;
}

/**
 * 要求当前会话角色等于 role，否则重定向到对应登录页。
 * 返回值保证 session 非空且 role 匹配，调用方可直接读取 session.user。
 *
 * 同时校验 JWT 中的 userId 在数据库中仍然存在：reseed 或手动删除账号后，
 * 旧 JWT 的 userId 会失效，导致班级/学生统计等查询静默返回 0。
 * 若 userId 已失效，携带 ?forceSignIn=1 跳登录页（proxy.ts 识别此参数并放行，
 * 避免"中间件看到 role → 回首页 → 服务端失效 → 回登录页"的死循环）。
 */
function hasRoleAccess(session: Session, targetRole: Role): boolean {
  const userRole = session.user?.role;
  if (targetRole === "student") return userRole === "student";
  if (targetRole === "teacher") return userRole === "teacher" || userRole === "admin";
  if (targetRole === "admin") {
    return userRole === "admin" || (userRole === "teacher" && Boolean(session.user.isAdmin));
  }
  return false;
}

export const requireRole = cache(async (role: Role): Promise<Session> => {
  const session = await auth();
  if (!session || !hasRoleAccess(session, role)) {
    redirect(buildLoginRedirect(role));
  }

  const userId = Number(session.user.id);
  if (!Number.isFinite(userId)) {
    redirect(buildLoginRedirect(role, true));
  }

  if (role === "admin") {
    const teacher = await prisma.teacher.findUnique({
      where: { id: userId },
      select: { id: true, isAdmin: true },
    });
    if (!teacher) redirect(buildLoginRedirect(role, true));
    if (!teacher.isAdmin) {
      redirect(session.user.role === "teacher" ? "/teacher" : buildLoginRedirect(role, true));
    }
  } else if (role === "teacher") {
    const exists = await prisma.teacher.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!exists) redirect(buildLoginRedirect(role, true));
  } else if (role === "student") {
    const exists = await prisma.student.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!exists) redirect(buildLoginRedirect(role, true));
  }

  return session;
});

/**
 * API 路由版鉴权：成功返回 { session, userId }，失败返回 { error: NextResponse }。
 * 用法：const g = await requireApiRole("teacher"); if (g.error) return g.error;
 * 注意：admin 鉴权额外实时查库核验 Teacher.isAdmin，防止降权后旧 JWT 继续调用管理接口。
 */
export async function requireApiRole(
  role: Role,
): Promise<
  | { session: Session; userId: number; error?: undefined }
  | { session?: undefined; userId?: undefined; error: NextResponse }
> {
  const session = await auth();
  if (!session?.user) {
    return { error: fail("UNAUTHORIZED", "未登录或会话已失效") };
  }
  if (!hasRoleAccess(session, role)) {
    return { error: fail("FORBIDDEN", "无权访问该资源") };
  }

  const userId = Number(session.user.id);
  if (!Number.isFinite(userId)) {
    return { error: fail("UNAUTHORIZED", "无效会话") };
  }

  if (role === "admin") {
    const teacher = await prisma.teacher.findUnique({
      where: { id: userId },
      select: { id: true, isAdmin: true },
    });
    if (!teacher) return { error: fail("UNAUTHORIZED", "账号不存在或已失效") };
    if (!teacher.isAdmin) return { error: fail("FORBIDDEN", "已无超管权限") };
  } else if (role === "teacher") {
    const teacher = await prisma.teacher.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!teacher) return { error: fail("UNAUTHORIZED", "账号不存在或已失效") };
  } else if (role === "student") {
    const student = await prisma.student.findUnique({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!student) return { error: fail("UNAUTHORIZED", "账号不存在或已停用") };
  }

  return { session, userId };
}
