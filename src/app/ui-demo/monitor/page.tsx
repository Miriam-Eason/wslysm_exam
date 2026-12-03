import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  getClassMonitorHeatmap,
  getClassMonitorOverview,
  resolveMonitorRange,
  toShanghaiDateStr,
} from "@/lib/teacher-monitor";
import { MonitorDemoWorkspace } from "@/components/ui-demo/monitor/monitor-demo-workspace";

export const metadata = {
  title: "学情监控（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoMonitorPage({
  searchParams,
}: {
  searchParams: Promise<{
    classId?: string;
    subject?: string;
    range?: string;
    date?: string;
  }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const [teacherMeta, classes] = await Promise.all([
    prisma.teacher.findUnique({
      where: { id: teacherId },
      select: { name: true, username: true, isAdmin: true },
    }),
    prisma.class.findMany({
      where: { teachers: { some: { teacherId } } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            enrollments: { where: { student: { deletedAt: null } } },
          },
        },
      },
    }),
  ]);

  const sp = await searchParams;
  const requestedId = Number(sp.classId);
  const initialClassId =
    Number.isInteger(requestedId) && classes.some((c) => c.id === requestedId)
      ? requestedId
      : (classes[0]?.id ?? null);

  const now = new Date();
  const todayDate = toShanghaiDateStr(now);
  const serverNowMs = now.getTime();
  const resolvedRange = resolveMonitorRange(sp.range, sp.date, now);
  const initialSubjectParam = sp.subject?.trim() || "all";

  const [initialOverview, initialHeatmap] =
    initialClassId !== null
      ? await Promise.all([
          getClassMonitorOverview(teacherId, initialClassId, {
            subjectKey: initialSubjectParam,
            range: resolvedRange.range,
            date: resolvedRange.date,
          }),
          getClassMonitorHeatmap(teacherId, initialClassId, {
            subjectKey: initialSubjectParam,
            days: 180,
          }),
        ])
      : [null, null];

  return (
    <MonitorDemoWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      classes={classes.map((c) => ({
        id: c.id,
        name: c.name,
        studentCount: c._count.enrollments,
      }))}
      initialClassId={initialClassId}
      initialSubjectKey={initialOverview?.selectedSubjectKey ?? "all"}
      initialRange={initialOverview?.rangeInfo.range ?? resolvedRange.range}
      initialDate={initialOverview?.rangeInfo.date ?? resolvedRange.date}
      todayDate={todayDate}
      serverNowMs={serverNowMs}
      initialOverview={initialOverview}
      initialHeatmap={initialHeatmap}
    />
  );
}
