import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherDashboard, normalizeDashboardRange } from "@/lib/teacher-dashboard";
import { DashboardDemoWorkspace } from "@/components/ui-demo/dashboard/dashboard-demo-workspace";

export const metadata = {
  title: "仪表盘（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);
  const sp = await searchParams;
  const initialRange = normalizeDashboardRange(sp.range) ?? "7d";

  const [teacherMeta, initialData] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: teacherId },
      select: { name: true, username: true, isAdmin: true },
    }),
    getTeacherDashboard(teacherId, initialRange),
  ]);

  return (
    <DashboardDemoWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      initialData={initialData}
    />
  );
}
