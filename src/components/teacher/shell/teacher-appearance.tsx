"use client";

import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useServerInsertedHTML } from "next/navigation";
import { ArcProvider, type ArcLinkProps } from "@/components/arc/lib/arc-provider";
import type { ThemePreference } from "@/components/arc/user-menu/user-menu";
import { ToastStack, ToastStackProvider } from "@/components/arc/toast-stack/toast-stack";

export const TEACHER_THEME_STORAGE_KEY = "teacher-theme-preference";
const THEME_CHANGE_EVENT = "teacher-theme-change";

// 首屏同步写入 <html> 外观属性，避免暗色/跟随系统模式下刷新产生白屏闪烁
const TEACHER_THEME_INIT_SCRIPT = `(function(){try{var k=${JSON.stringify(
  TEACHER_THEME_STORAGE_KEY,
)};var p=window.localStorage.getItem(k);var pref=(p==="light"||p==="dark"||p==="system")?p:"system";var dark=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;var resolved=pref==="system"?(dark?"dark":"light"):pref;var r=document.documentElement;r.setAttribute("data-theme",resolved);r.setAttribute("data-accent","blue");r.setAttribute("data-arc-radius","refined");}catch(e){}})();`;

function NextArcLink({ href, ...rest }: ArcLinkProps) {
  return <Link href={href} prefetch={false} {...rest} />;
}

function isThemePreference(value: string | null): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

function subscribeThemePreference(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === TEACHER_THEME_STORAGE_KEY) callback();
  };
  const onCustom = () => callback();
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onCustom);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onCustom);
  };
}

function getThemeSnapshot(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(TEACHER_THEME_STORAGE_KEY);
    return isThemePreference(raw) ? raw : "system";
  } catch {
    return "system";
  }
}

function getServerThemeSnapshot(): ThemePreference {
  return "system";
}

type TeacherAppearanceContextValue = {
  themePreference: ThemePreference;
  setThemePreferenceWithTransition: (next: ThemePreference) => void;
};

const TeacherAppearanceContext = createContext<TeacherAppearanceContextValue | null>(null);

export function useTeacherAppearance() {
  const ctx = useContext(TeacherAppearanceContext);
  if (!ctx) {
    throw new Error("useTeacherAppearance must be used inside TeacherAppearanceProvider");
  }
  return ctx;
}

export function TeacherAppearanceProvider({ children }: { children: ReactNode }) {
  const hasInsertedThemeScriptRef = useRef(false);

  // 仅在 SSR HTML 流中注入一次首屏主题脚本；客户端为 no-op，不会在 React 客户端树中渲染 <script>
  useServerInsertedHTML(() => {
    if (hasInsertedThemeScriptRef.current) return null;
    hasInsertedThemeScriptRef.current = true;
    return (
      <script
        id="teacher-theme-init"
        dangerouslySetInnerHTML={{ __html: TEACHER_THEME_INIT_SCRIPT }}
      />
    );
  });

  const themePreference = useSyncExternalStore(
    subscribeThemePreference,
    getThemeSnapshot,
    getServerThemeSnapshot,
  );

  // 切换主题时同步写入 <html> 属性并在 system 模式下监听系统主题变化
  useEffect(() => {
    const root = document.documentElement;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = () => {
      const resolved =
        themePreference === "system" ? (mql.matches ? "dark" : "light") : themePreference;
      root.setAttribute("data-theme", resolved);
    };

    applyTheme();
    root.setAttribute("data-accent", "blue");
    root.setAttribute("data-arc-radius", "refined");

    if (themePreference === "system") {
      mql.addEventListener("change", applyTheme);
    }

    return () => {
      mql.removeEventListener("change", applyTheme);
    };
  }, [themePreference]);

  // 仅在离开教师端布局（如双身份教师切换至 /admin）时清理，避免主题属性污染其他区域
  useEffect(() => {
    return () => {
      const root = document.documentElement;
      root.removeAttribute("data-theme");
      root.removeAttribute("data-accent");
      root.removeAttribute("data-arc-radius");
    };
  }, []);

  function setThemePreferenceWithTransition(next: ThemePreference) {
    const persist = () => {
      try {
        window.localStorage.setItem(TEACHER_THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors in private mode
      }
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    };

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };
    if (!prefersReduced && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(persist);
    } else {
      persist();
    }
  }

  return (
    <TeacherAppearanceContext.Provider
      value={{
        themePreference,
        setThemePreferenceWithTransition,
      }}
    >
      <ArcProvider link={NextArcLink}>
        <ToastStackProvider duration={3200}>
          <div className="teacherArcRoot">{children}</div>
          <ToastStack position="bottom-right" label="操作通知" />
        </ToastStackProvider>
      </ArcProvider>
    </TeacherAppearanceContext.Provider>
  );
}
