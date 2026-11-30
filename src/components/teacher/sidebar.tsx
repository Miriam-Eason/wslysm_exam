"use client";

import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, BookOpen, FileSpreadsheet, FileText, Activity } from "lucide-react";
import { ResponsiveSidebar, type ShellNavItem } from "@/components/layout/responsive-shell";
import { ChangePasswordDialog } from "@/components/teacher/change-password-dialog";

export function TeacherSidebar({
  userName,
  isAdmin,
}: {
  userName: string;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const statsMatch = pathname.match(/^\/teacher\/exams\/\d+\/stats/);

  const nav: ShellNavItem[] = [
    { href: "/teacher", label: "仪表盘", icon: LayoutDashboard },
    { href: "/teacher/classes", label: "班级管理", icon: Users },
    { href: "/teacher/monitor", label: "学情监控", icon: Activity },
    { href: "/teacher/banks", label: "题库管理", icon: BookOpen },
    { href: "/teacher/papers", label: "试卷管理", icon: FileSpreadsheet },
    {
      href: "/teacher/exams",
      label: "考试管理",
      icon: FileText,
      showSubItems: Boolean(statsMatch),
      subItems: statsMatch
        ? [
            { href: `${statsMatch[0]}#score-buckets`, label: "分数段分布" },
            { href: `${statsMatch[0]}#question-stats`, label: "每题作答情况" },
            { href: `${statsMatch[0]}#student-scores`, label: "学生成绩" },
          ]
        : undefined,
    },
  ];

  return (
    <ResponsiveSidebar
      nav={nav}
      rootHref="/teacher"
      userName={userName}
      roleLabel={isAdmin ? "教师（兼超管）" : "教师"}
      signOutRedirectTo="/teacher/login"
      switchRole={isAdmin ? { href: "/admin", label: "切换至超管控制台" } : null}
      footerExtra={<ChangePasswordDialog />}
    />
  );
}
