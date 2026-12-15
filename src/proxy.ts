// 路由鉴权与角色隔离（PRD §15）。
// 用 Edge 安全的 authConfig 构建 middleware 实例（不引入 Prisma），仅解析 JWT 判定角色。
import NextAuth from "next-auth";
import { NextResponse } from "next/server";

import { authConfig } from "@/auth.config";
import type { Role } from "@/lib/validations/auth";

const { auth } = NextAuth(authConfig);

// 受保护区域：前缀 → 角色 + 对应登录页。
const AREAS: { prefix: string; role: Role; login: string }[] = [
  { prefix: "/admin", role: "admin", login: "/superadmin" },
  { prefix: "/teacher", role: "teacher", login: "/?role=teacher" },
  { prefix: "/student", role: "student", login: "/?role=student" },
];

const LEGACY_LOGIN_ROLE: Record<string, "teacher" | "student"> = {
  "/teacher/login": "teacher",
  "/student/login": "student",
};

const LOGIN_PAGES = ["/", "/superadmin"];

function homeForRole(role: Role): string {
  return AREAS.find((a) => a.role === role)?.prefix ?? "/";
}

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const role = req.auth?.user?.role as Role | undefined;
  const isAdmin = Boolean(req.auth?.user?.isAdmin);

  // 旧超管登录地址不再提供页面，统一收口到独立入口，且丢弃其回跳参数。
  if (pathname === "/admin/login") {
    return NextResponse.redirect(new URL("/superadmin", req.nextUrl));
  }

  // 旧教师/学生登录路由统一收口至根路径 /，保留回跳与强制重登参数。
  const legacyRole = LEGACY_LOGIN_ROLE[pathname];
  if (legacyRole) {
    const forceSignIn = req.nextUrl.searchParams.get("forceSignIn");
    if (role && !forceSignIn) {
      return NextResponse.redirect(new URL(homeForRole(role), req.nextUrl));
    }
    const target = new URL("/", req.nextUrl);
    target.searchParams.set("role", legacyRole);
    const cb = req.nextUrl.searchParams.get("callbackUrl");
    if (cb) target.searchParams.set("callbackUrl", cb);
    if (forceSignIn) target.searchParams.set("forceSignIn", forceSignIn);
    return NextResponse.redirect(target);
  }

  // 登录页是独立公开路由，但已登录用户不应再次看到任何登录页。
  if (LOGIN_PAGES.includes(pathname)) {
    // forceSignIn=1 由服务端校验发现 JWT 中的 userId 已失效时附加。
    const forceSignIn = req.nextUrl.searchParams.get("forceSignIn");
    if (role && !forceSignIn) {
      return NextResponse.redirect(new URL(homeForRole(role), req.nextUrl));
    }
    return NextResponse.next();
  }

  // 命中哪个受保护区域（精确等于前缀，或以「前缀/」开头）
  const area = AREAS.find(
    (a) => pathname === a.prefix || pathname.startsWith(a.prefix + "/"),
  );
  if (!area) return NextResponse.next(); // 非受保护区域，放行

  // 受保护页面：未登录 → 跳本区域登录页（带 callbackUrl 回跳）
  if (!role) {
    const url = new URL(area.login, req.nextUrl);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  // 双身份账号（isAdmin=true）允许在 /teacher 与 /admin 间自由切换；与 /student 彻底隔离
  const allowedDualAdmin =
    isAdmin &&
    (role === "teacher" || role === "admin") &&
    (area.role === "teacher" || area.role === "admin");

  // 已登录但角色不符 → 跨角色拦截，送回各自首页
  if (role !== area.role && !allowedDualAdmin) {
    return NextResponse.redirect(new URL(homeForRole(role), req.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  // 根路径统一登录页、受保护区域及超管登录页；不触达 /api/auth/*、静态资源。
  matcher: ["/", "/teacher/:path*", "/admin/:path*", "/student/:path*", "/superadmin/:path*"],
};
