import { PortalLoginCard } from "@/components/auth/portal-login-card";

export const metadata = { title: "学生登录 · 无锡旅游商贸助学宝" };

export default function StudentLoginPage() {
  return <PortalLoginCard initialRole="student" />;
}
