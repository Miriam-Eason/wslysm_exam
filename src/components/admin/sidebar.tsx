"use client";

import { Building2, LayoutDashboard, GraduationCap, Users, Database } from "lucide-react";
import { ResponsiveSidebar, type ShellNavItem } from "@/components/layout/responsive-shell";

const NAV: ShellNavItem[] = [
  { href: "/admin", label: "控制台", icon: LayoutDashboard },
  { href: "/admin/departments", label: "系部与科目", icon: Building2 },
  { href: "/admin/teachers", label: "教师账号", icon: GraduationCap },
  { href: "/admin/students", label: "学生账号", icon: Users },
  { href: "/admin/browse", label: "数据浏览", icon: Database },
];

export function AdminSidebar({ userName }: { userName: string }) {
  return (
    <ResponsiveSidebar
      nav={NAV}
      rootHref="/admin"
      userName={userName}
      roleLabel="超级管理员"
      signOutRedirectTo="/superadmin"
      switchRole={{ href: "/teacher", label: "切换至教师工作台" }}
    />
  );
}
