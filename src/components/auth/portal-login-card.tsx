"use client";

import { useState } from "react";
import Link from "next/link";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { AuthStage } from "./auth-stage";
import { LoginBrand } from "./login-brand";
import { LoginForm } from "./login-form";
import styles from "./portal-login-card.module.css";

type PortalRole = "student" | "teacher";

const PORTAL_CONFIG: Record<
  PortalRole,
  {
    loginPath: string;
    homePath: string;
    subtitle: string;
    identifierLabel: string;
    identifierPlaceholder: string;
    pageTitle: string;
  }
> = {
  student: {
    loginPath: "/student/login",
    homePath: "/student",
    subtitle: "使用学号登录，开始练习与考试",
    identifierLabel: "学号",
    identifierPlaceholder: "请输入学号",
    pageTitle: "学生登录 · 无锡旅游商贸助学宝",
  },
  teacher: {
    loginPath: "/teacher/login",
    homePath: "/teacher",
    subtitle: "使用教师账号登录，管理班级、题库与学情",
    identifierLabel: "用户名",
    identifierPlaceholder: "请输入教师账号",
    pageTitle: "教师登录 · 无锡旅游商贸助学宝",
  },
};

export function PortalLoginCard({ initialRole }: { initialRole: PortalRole }) {
  const [activeRole, setActiveRole] = useState<PortalRole>(initialRole);
  const cfg = PORTAL_CONFIG[activeRole];

  function handleRoleSwitch(nextRaw: string) {
    const next = (nextRaw === "teacher" ? "teacher" : "student") as PortalRole;
    if (next === activeRole) return;
    setActiveRole(next);

    if (typeof window !== "undefined") {
      const nextCfg = PORTAL_CONFIG[next];
      const sp = new URLSearchParams(window.location.search);
      const cb = sp.get("callbackUrl");
      const keepCb = cb && (cb === nextCfg.homePath || cb.startsWith(nextCfg.homePath + "/"));
      const nextUrl = keepCb
        ? `${nextCfg.loginPath}?callbackUrl=${encodeURIComponent(cb)}`
        : nextCfg.loginPath;
      window.history.replaceState(null, "", nextUrl);
      document.title = nextCfg.pageTitle;
    }
  }

  return (
    <AuthStage surface="light" maxWidth="sm">
      <div className={styles.shell}>
        <section className={styles.card} aria-label="账号登录">
          <LoginBrand variant="wordmark" align="center" subtitle={cfg.subtitle} />

          <SegmentedControl
            label="选择登录身份"
            fullWidth
            value={activeRole}
            onValueChange={handleRoleSwitch}
            options={[
              { value: "student", label: "学生端" },
              { value: "teacher", label: "教师端" },
            ]}
          />

          <LoginForm
            role={activeRole}
            identifierLabel={cfg.identifierLabel}
            identifierPlaceholder={cfg.identifierPlaceholder}
            homePath={cfg.homePath}
          />
        </section>

        <div className={styles.footerRow}>
          <Link href="/" prefetch={false} className={styles.backLink}>
            返回入口选择
          </Link>
        </div>
      </div>
    </AuthStage>
  );
}
