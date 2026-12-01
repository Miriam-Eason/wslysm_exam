"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { ArcProvider, type ArcLinkProps } from "@/components/arc/lib/arc-provider";
import type { ThemePreference } from "@/components/arc/user-menu/user-menu";
import { ToastStack, ToastStackProvider } from "@/components/arc/toast-stack/toast-stack";

function NextArcLink({ href, ...rest }: ArcLinkProps) {
  return <Link href={href} {...rest} />;
}

type DemoAppearanceContextValue = {
  themePreference: ThemePreference;
  setThemePreferenceWithTransition: (next: ThemePreference) => void;
};

const DemoAppearanceContext = createContext<DemoAppearanceContextValue | null>(null);

export function useDemoAppearance() {
  const ctx = useContext(DemoAppearanceContext);
  if (!ctx) {
    throw new Error("useDemoAppearance must be used inside ArcDemoAppearanceProvider");
  }
  return ctx;
}

export function ArcDemoAppearanceProvider({ children }: { children: ReactNode }) {
  // 服务端与首屏渲染保持固定初始值，防止 hydration mismatch
  const [themePreference, setThemePreference] = useState<ThemePreference>("light");

  useEffect(() => {
    const root = document.documentElement;
    const prevTheme = root.getAttribute("data-theme");
    const prevAccent = root.getAttribute("data-accent");
    const prevRadius = root.getAttribute("data-arc-radius");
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
      if (prevTheme === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", prevTheme);
      if (prevAccent === null) root.removeAttribute("data-accent");
      else root.setAttribute("data-accent", prevAccent);
      if (prevRadius === null) root.removeAttribute("data-arc-radius");
      else root.setAttribute("data-arc-radius", prevRadius);
    };
  }, [themePreference]);

  function setThemePreferenceWithTransition(next: ThemePreference) {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => void;
    };
    if (!prefersReduced && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(() => setThemePreference(next));
    } else {
      setThemePreference(next);
    }
  }

  return (
    <DemoAppearanceContext.Provider
      value={{
        themePreference,
        setThemePreferenceWithTransition,
      }}
    >
      <ArcProvider link={NextArcLink}>
        <ToastStackProvider duration={3200}>
          <div className="arcDemoRoot">{children}</div>
          <ToastStack position="bottom-right" label="操作通知" />
        </ToastStackProvider>
      </ArcProvider>
    </DemoAppearanceContext.Provider>
  );
}
