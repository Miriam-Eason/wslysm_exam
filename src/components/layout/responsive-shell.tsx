"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/auth/sign-out-button";

export type ShellNavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  subItems?: { href: string; label: string }[];
  showSubItems?: boolean;
};

type ResponsiveSidebarProps = {
  nav: ShellNavItem[];
  rootHref: string;
  userName: string;
  roleLabel: string;
  signOutRedirectTo: string;
  switchRole?: { href: string; label: string } | null;
  footerExtra?: React.ReactNode;
};

function SidebarContent({
  nav,
  rootHref,
  userName,
  roleLabel,
  signOutRedirectTo,
  switchRole,
  footerExtra,
  onNavigate,
}: ResponsiveSidebarProps & { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-surface-container-low">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link href={rootHref} prefetch={false} onClick={onNavigate} className="block w-full">
          <Image
            src="/school-logo.png"
            alt="无锡旅游商贸助学宝"
            width={1500}
            height={234}
            priority
            className="h-auto w-full max-w-[180px]"
          />
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
        {nav.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== rootHref && pathname.startsWith(item.href + "/"));

          return (
            <div key={item.href} className="flex flex-col gap-1">
              <Link
                href={item.href}
                prefetch={false}
                onClick={onNavigate}
                className={cn(
                  "relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary-container text-primary"
                    : "text-on-surface-variant hover:bg-surface-container",
                )}
              >
                {active && (
                  <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-primary" />
                )}
                <Icon className="size-4 shrink-0" />
                <span>{item.label}</span>
              </Link>

              {item.showSubItems && item.subItems && item.subItems.length > 0 && (
                <div className="ml-[1.15rem] flex flex-col gap-0.5 border-l border-outline-variant/60 pl-4">
                  {item.subItems.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      prefetch={false}
                      onClick={onNavigate}
                      className="rounded-lg px-2.5 py-1.5 text-[13px] text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-outline-variant/60 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-sm font-semibold text-primary">
            {userName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-on-surface">{userName}</p>
            <p className="text-xs text-on-surface-variant">{roleLabel}</p>
          </div>
        </div>

        {switchRole && (
          <Link
            href={switchRole.href}
            prefetch={false}
            onClick={onNavigate}
            className="mb-2 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-3 text-xs font-semibold text-primary transition hover:bg-primary-container/50"
          >
            <ArrowLeftRight className="size-3.5" />
            {switchRole.label}
          </Link>
        )}

        {footerExtra}

        <SignOutButton
          redirectTo={signOutRedirectTo}
          className="flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold transition active:scale-[0.98]"
          style={{ background: "rgba(120,120,128,0.12)", color: "#ff3b30" }}
        />
      </div>
    </div>
  );
}

export function ResponsiveSidebar(props: ResponsiveSidebarProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  return (
    <>
      {/* 桌面端固定侧栏 (> 860px) */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-outline-variant/80 min-[861px]:block">
        <SidebarContent {...props} />
      </aside>

      {/* 移动端顶部栏 (<= 860px) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-outline-variant/70 bg-surface-container-lowest/90 px-4 backdrop-blur-md min-[861px]:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="打开导航菜单"
          className="inline-flex size-9 items-center justify-center rounded-lg text-on-surface hover:bg-surface-container"
        >
          <Menu className="size-5" />
        </button>

        <Link href={props.rootHref} prefetch={false} className="flex items-center">
          <Image
            src="/school-logo.png"
            alt="无锡旅游商贸助学宝"
            width={1500}
            height={234}
            className="h-6 w-auto"
          />
        </Link>

        <div
          title={`${props.userName}（${props.roleLabel}）`}
          className="flex size-8 items-center justify-center rounded-full bg-primary-container text-xs font-semibold text-primary"
        >
          {props.userName.slice(0, 1)}
        </div>
      </header>

      {/* 移动端侧滑抽屉 */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex min-[861px]:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col border-r border-outline-variant shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="关闭导航菜单"
              className="absolute right-3 top-3.5 z-20 inline-flex size-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container"
            >
              <X className="size-4" />
            </button>
            <SidebarContent {...props} onNavigate={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
