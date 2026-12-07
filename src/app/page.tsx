import Link from "next/link";
import { ArrowRight, BookOpen, GraduationCap } from "lucide-react";
import { AuthStage } from "@/components/auth/auth-stage";
import { LoginBrand } from "@/components/auth/login-brand";
import styles from "./home-portal.module.css";

// 入口落地页：仅公开学生、教师登录导航。
const PORTALS = [
  {
    href: "/student/login",
    title: "学生端",
    desc: "做题、练习、考试与错题复习",
    kind: "student" as const,
  },
  {
    href: "/teacher/login",
    title: "教师端",
    desc: "班级、题库、组卷与学情监控",
    kind: "teacher" as const,
  },
];

export default function Home() {
  return (
    <AuthStage surface="light" maxWidth="md">
      <div className={styles.portal}>
        <LoginBrand
          variant="wordmark"
          align="center"
          subtitle="智能题库练测平台，请选择登录入口"
        />

        <nav className={styles.grid} aria-label="登录入口">
          {PORTALS.map((portal) => (
            <Link key={portal.href} href={portal.href} prefetch={false} className={styles.card}>
              <div className={styles.cardTop}>
                <span className={styles.cardIdentity}>
                  {portal.kind === "student" ? (
                    <GraduationCap
                      className={styles.cardIcon}
                      size={20}
                      strokeWidth={1.75}
                      aria-hidden={true}
                    />
                  ) : (
                    <BookOpen
                      className={styles.cardIcon}
                      size={20}
                      strokeWidth={1.75}
                      aria-hidden={true}
                    />
                  )}
                  <h2 className={styles.cardTitle}>{portal.title}</h2>
                </span>
                <ArrowRight
                  className={styles.cardArrow}
                  size={18}
                  strokeWidth={1.75}
                  aria-hidden={true}
                />
              </div>
              <p className={styles.cardDesc}>{portal.desc}</p>
            </Link>
          ))}
        </nav>
      </div>
    </AuthStage>
  );
}
