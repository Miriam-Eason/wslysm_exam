import "@/components/arc/foundation.css";
import "./teacher.css";

import { requireRole } from "@/lib/auth-guard";
import { AppMotionProvider } from "@/components/motion/provider";
import { TeacherAppearanceProvider } from "@/components/teacher/shell/teacher-appearance";

// 教师端统一框架：服务端二次鉴权 + Arc 动效/外观上下文（桌面侧栏与移动端悬浮条由 TeacherShell 承载）。
export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireRole("teacher");

  return (
    <AppMotionProvider>
      <TeacherAppearanceProvider>{children}</TeacherAppearanceProvider>
    </AppMotionProvider>
  );
}
