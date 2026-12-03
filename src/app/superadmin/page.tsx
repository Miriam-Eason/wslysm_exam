import { AuthStage } from "@/components/auth/auth-stage";
import { LoginBrand } from "@/components/auth/login-brand";
import { LoginForm } from "@/components/auth/login-form";
import styles from "@/components/auth/portal-login-card.module.css";

export const metadata = { title: "超管登录 · 无锡旅游商贸助学宝" };

export default function SuperadminLoginPage() {
  return (
    <AuthStage surface="dark" maxWidth="sm">
      <section className={styles.card} aria-label="管理员登录">
        <LoginBrand
          variant="icon"
          align="center"
          subtitle="超管控制台 · 仅限管理员账号访问"
        />

        <LoginForm
          role="admin"
          identifierLabel="管理员账号"
          identifierPlaceholder="请输入管理员账号"
          homePath="/admin"
        />
      </section>
    </AuthStage>
  );
}
