"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Users,
} from "lucide-react";
import { AnimatePresence, useReducedMotion } from "motion/react";
import { m } from "@/components/motion";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import { Input } from "@/components/arc/input/input";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import {
  UserMenu,
  type UserMenuItem,
  type UserMenuUser,
} from "@/components/arc/user-menu/user-menu";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { teacherRoutes } from "@/components/teacher/routes";
import { useTeacherAppearance } from "./teacher-appearance";
import styles from "./teacher-shell.module.css";

export type TeacherNavKey = "dashboard" | "classes" | "monitor" | "banks" | "papers" | "exams";

type NavItem = {
  id: TeacherNavKey;
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; "aria-hidden"?: boolean }>;
};

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", href: teacherRoutes.dashboard(), label: "仪表盘", icon: LayoutDashboard },
  { id: "classes", href: teacherRoutes.classes(), label: "班级管理", icon: Users },
  { id: "monitor", href: teacherRoutes.monitor(), label: "学情监控", icon: Activity },
  { id: "banks", href: teacherRoutes.banks(), label: "题库管理", icon: BookOpen },
  { id: "papers", href: teacherRoutes.papers(), label: "试卷管理", icon: FileSpreadsheet },
  { id: "exams", href: teacherRoutes.exams(), label: "考试管理", icon: FileText },
];

type TeacherAccountContextValue = {
  user: UserMenuUser;
  items: UserMenuItem[];
};

const TeacherAccountContext = createContext<TeacherAccountContextValue | null>(null);

export function MobileUserMenuButton() {
  const ctx = useContext(TeacherAccountContext);
  const { themePreference, setThemePreferenceWithTransition } = useTeacherAppearance();
  if (!ctx) return null;

  return (
    <UserMenu
      user={ctx.user}
      align="end"
      showTheme
      theme={themePreference}
      onThemeChange={setThemePreferenceWithTransition}
      items={ctx.items}
      onSignOut={() => signOut({ redirectTo: "/teacher/login" })}
    />
  );
}

export type TeacherShellProps = {
  userName: string;
  userUsername: string;
  userDepartmentName?: string | null;
  isAdmin: boolean;
  activeNav?: TeacherNavKey;
  mobileNavOpen: boolean;
  onMobileNavOpenChange: (open: boolean) => void;
  mobileBackHref?: string;
  mobileBackLabel?: string;
  mobileBackRaised?: boolean;
  onMobileBack?: () => void;
  children: React.ReactNode;
};

export function TeacherShell({
  userName,
  userUsername,
  userDepartmentName,
  isAdmin,
  activeNav = "banks",
  mobileNavOpen,
  onMobileNavOpenChange,
  mobileBackHref,
  mobileBackLabel = "返回上一页",
  mobileBackRaised = false,
  onMobileBack,
  children,
}: TeacherShellProps) {
  const router = useRouter();
  const reduced = useReducedMotion() ?? false;
  const { toast } = useToastStack();
  const { themePreference, setThemePreferenceWithTransition } = useTeacherAppearance();

  const [pwdOpen, setPwdOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onMobileNavOpenChange(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen, onMobileNavOpenChange]);

  const tooShort = newPassword.length > 0 && newPassword.length < 6;
  const mismatch =
    newPassword.length > 0 && confirmPassword.length > 0 && newPassword !== confirmPassword;
  const canSubmitPwd =
    oldPassword.length > 0 &&
    newPassword.length >= 6 &&
    confirmPassword.length > 0 &&
    newPassword === confirmPassword &&
    !pwdBusy;

  function openPasswordDialog() {
    onMobileNavOpenChange(false);
    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwdError(null);
    setPwdOpen(true);
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmitPwd) return;
    setPwdBusy(true);
    setPwdError(null);
    try {
      const res = await fetch("/api/teacher/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oldPassword, newPassword, confirmPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "修改失败，请重试");
      }
      setPwdOpen(false);
      toast({ type: "success", title: "密码已修改，请重新登录" });
      await signOut({ redirectTo: "/teacher/login" });
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : "修改失败，请重试");
      setPwdBusy(false);
    }
  }

  const userMenuItems: UserMenuItem[] = [
    ...(isAdmin
      ? [
          {
            label: "超管控制台",
            icon: <ArrowLeftRight size={16} strokeWidth={1.75} aria-hidden={true} />,
            onSelect: () => {
              onMobileNavOpenChange(false);
              router.push("/admin");
            },
          } satisfies UserMenuItem,
        ]
      : []),
    {
      label: "修改密码",
      icon: <KeyRound size={16} strokeWidth={1.75} aria-hidden={true} />,
      onSelect: openPasswordDialog,
    },
  ];

  const identitySubtitle = `@${userUsername} · ${userDepartmentName?.trim() || "未分配系部"}`;

  const userPayload: UserMenuUser = {
    name: userName,
    email: identitySubtitle,
    plan: isAdmin ? "管理员" : "教师",
  };

  return (
    <TeacherAccountContext.Provider value={{ user: userPayload, items: userMenuItems }}>
      <div className={styles.shell}>
        <aside className={styles.desktopNav} aria-label="教师端导航">
          <div className={styles.brandBar}>
            <Link href={teacherRoutes.dashboard()} prefetch={false} className={styles.brandLink}>
              <span className={styles.brandMark}>
                <GraduationCap size={20} strokeWidth={1.75} aria-hidden={true} />
              </span>
              <span className={styles.brandTitle}>助学宝 · 教师端</span>
            </Link>
          </div>

          <nav className={styles.navList}>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeNav;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  prefetch={false}
                  className={styles.navLink}
                  data-active={isActive ? "true" : undefined}
                >
                  <Icon size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className={styles.navFooter}>
            <UserMenu
              user={userPayload}
              showName
              triggerSubtitle={identitySubtitle}
              align="start"
              showTheme
              theme={themePreference}
              onThemeChange={setThemePreferenceWithTransition}
              items={userMenuItems}
              onSignOut={() => signOut({ redirectTo: "/teacher/login" })}
              className={styles.userMenuFull}
            />
          </div>
        </aside>

        <div className={styles.mainColumn}>
          <main className={styles.contentContainer}>{children}</main>
        </div>

        {/* 移动端左下角悬浮返回上一级按钮（仅在子层级视图展示） */}
        <AnimatePresence>
          {(mobileBackHref || onMobileBack) && !mobileNavOpen && (
            <m.button
              key="mobile-back-fab"
              type="button"
              className={styles.mobileBackFab}
              data-raised={mobileBackRaised ? "true" : undefined}
              aria-label={mobileBackLabel}
              title={mobileBackLabel}
              onClick={() => {
                if (onMobileBack) {
                  onMobileBack();
                } else if (mobileBackHref) {
                  router.push(mobileBackHref);
                }
              }}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.82, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                reduced
                  ? { opacity: 0, transition: { duration: 0 } }
                  : {
                      opacity: 0,
                      scale: 0.82,
                      y: 10,
                      transition: {
                        duration: motionTokens.duration.exit,
                        ease: [...motionTokens.ease.exit],
                      },
                    }
              }
              transition={reduced ? { duration: 0 } : motionTokens.spring.snappy}
            >
              <ArrowLeft size={20} strokeWidth={1.75} aria-hidden={true} />
            </m.button>
          )}
        </AnimatePresence>

        {/* 移动端屏幕中央 6 个独立悬浮功能按钮 */}
        <AnimatePresence>
          {mobileNavOpen && (
            <m.div
              key="mobile-center-nav"
              className={styles.mobileNavBackdrop}
              role="dialog"
              aria-modal="true"
              aria-label="切换功能区"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: {
                  duration: reduced ? motionTokens.duration.instant : motionTokens.duration.exit,
                  ease: [...motionTokens.ease.exit],
                },
              }}
              transition={{
                duration: reduced ? motionTokens.duration.instant : motionTokens.duration.standard,
                ease: [...motionTokens.ease.enter],
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) onMobileNavOpenChange(false);
              }}
            >
              <nav className={styles.mobileNavGrid} aria-label="功能区快捷切换">
                {NAV_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive = item.id === activeNav;
                  return (
                    <m.div
                      key={item.id}
                      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        reduced
                          ? { opacity: 0, transition: { duration: 0 } }
                          : {
                              opacity: 0,
                              scale: 0.92,
                              y: 6,
                              transition: {
                                duration: motionTokens.duration.exit,
                                ease: [...motionTokens.ease.exit],
                              },
                            }
                      }
                      transition={
                        reduced
                          ? { duration: motionTokens.duration.instant }
                          : {
                              ...motionTokens.spring.smooth,
                              delay: idx * motionTokens.stagger.item,
                            }
                      }
                    >
                      <Link
                        href={item.href}
                        prefetch={false}
                        className={styles.mobileNavPill}
                        data-active={isActive ? "true" : undefined}
                        onClick={() => onMobileNavOpenChange(false)}
                      >
                        <Icon size={16} strokeWidth={1.75} aria-hidden={true} />
                        <span>{item.label}</span>
                      </Link>
                    </m.div>
                  );
                })}
              </nav>
            </m.div>
          )}
        </AnimatePresence>

        <Dialog open={pwdOpen} onOpenChange={setPwdOpen}>
          <DialogContent title="修改密码" description="修改后需使用新密码重新登录。">
            <form onSubmit={handlePasswordSubmit} className={styles.passwordForm}>
              {pwdError && (
                <Alert tone="danger" title="无法修改密码" onDismiss={() => setPwdError(null)}>
                  {pwdError}
                </Alert>
              )}

              <Input
                label="原密码"
                type="password"
                autoComplete="current-password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="请输入原密码"
                required
                disabled={pwdBusy}
              />

              <Input
                label="新密码"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="至少 6 位"
                error={tooShort ? "新密码至少 6 位" : undefined}
                required
                disabled={pwdBusy}
              />

              <Input
                label="确认新密码"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="请再次输入新密码"
                error={mismatch ? "两次输入的新密码不一致" : undefined}
                required
                disabled={pwdBusy}
              />

              <div className={styles.passwordFooter}>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pwdBusy}
                  onClick={() => setPwdOpen(false)}
                >
                  取消
                </Button>
                <Button type="submit" variant="primary" loading={pwdBusy} disabled={!canSubmitPwd}>
                  确认修改
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </TeacherAccountContext.Provider>
  );
}
