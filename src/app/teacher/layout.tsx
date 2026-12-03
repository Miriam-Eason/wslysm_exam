import "@/components/arc/foundation.css";
import "./teacher.css";

import { requireRole } from "@/lib/auth-guard";
import {
  TEACHER_THEME_STORAGE_KEY,
  TeacherAppearanceProvider,
} from "@/components/teacher/shell/teacher-appearance";

// 首屏同步写入 <html> 外观属性，避免暗色/跟随系统模式下刷新产生白屏闪烁
const TEACHER_THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  TEACHER_THEME_STORAGE_KEY,
)};var p=window.localStorage.getItem(k);var pref=(p==="light"||p==="dark"||p==="system")?p:"system";var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var resolved=pref==="system"?(dark?"dark":"light"):pref;var r=document.documentElement;r.setAttribute("data-theme",resolved);r.setAttribute("data-accent","blue");r.setAttribute("data-arc-radius","refined");}catch(e){}})();`;

// 教师端统一框架：服务端二次鉴权 + Arc 外观上下文（桌面侧栏与移动端悬浮条由 TeacherShell 承载）。
export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireRole("teacher");

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: TEACHER_THEME_INIT_SCRIPT }} />
      <TeacherAppearanceProvider>{children}</TeacherAppearanceProvider>
    </>
  );
}
