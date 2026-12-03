import { PortalLoginCard } from "@/components/auth/portal-login-card";

export const metadata = { title: "教师登录 · 无锡旅游商贸助学宝" };

export default function TeacherLoginPage() {
  return <PortalLoginCard initialRole="teacher" />;
}
