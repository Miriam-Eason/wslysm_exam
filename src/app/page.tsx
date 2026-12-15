import { PortalLoginCard } from "@/components/auth/portal-login-card";

export const metadata = {
  title: "账号登录 · 无锡旅游商贸助学宝",
};

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; callbackUrl?: string }>;
}) {
  const sp = await searchParams;
  const initialRole =
    sp.role === "teacher"
      ? "teacher"
      : sp.role === "student"
        ? "student"
        : sp.callbackUrl === "/teacher" || sp.callbackUrl?.startsWith("/teacher/")
          ? "teacher"
          : "student";

  return <PortalLoginCard initialRole={initialRole} />;
}
