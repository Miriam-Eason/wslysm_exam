import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import {
  getClassMonitorHeatmap,
  getClassMonitorOverview,
  resolveMonitorRange,
  toShanghaiDateStr,
} from "@/lib/teacher-monitor";
import { MonitorWorkspace } from "@/components/teacher/monitor/monitor-workspace";

export const metadata = {
  title: "学情监控 · 无锡旅游商贸助学宝",
};

export default async function TeacherMonitorPage({
  searchParams,
}: {
  searchParams: Promise<{
    classId?: string;
    subject?: string;
    range?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
  }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const [teacherMeta, classes] = await Promise.all([
    getTeacherShellMeta(teacherId),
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
  const resolvedRange = resolveMonitorRange(
    {
      range: sp.range,
      date: sp.date,
      startDate: sp.startDate,
      endDate: sp.endDate,
    },
    now,
  );
  const initialSubjectParam = sp.subject?.trim() || "all";

  const [initialOverview, initialHeatmap] =
    initialClassId !== null
      ? await Promise.all([
          getClassMonitorOverview(teacherId, initialClassId, {
            subjectKey: initialSubjectParam,
            range: resolvedRange.range,
            startDate: resolvedRange.startDate,
            endDate: resolvedRange.endDate,
          }),
          getClassMonitorHeatmap(teacherId, initialClassId, {
            subjectKey: initialSubjectParam,
            days: 180,
          }),
        ])
      : [null, null];

  return (
    <MonitorWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      userDepartmentName={teacherMeta?.departmentName ?? null}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      classes={classes.map((c) => ({
        id: c.id,
        name: c.name,
        studentCount: c._count.enrollments,
      }))}
      initialClassId={initialClassId}
      initialSubjectKey={initialOverview?.selectedSubjectKey ?? "all"}
      initialRange={initialOverview?.rangeInfo.range ?? resolvedRange.range}
      initialStartDate={initialOverview?.rangeInfo.startDate ?? resolvedRange.startDate}
      initialEndDate={initialOverview?.rangeInfo.endDate ?? resolvedRange.endDate}
      todayDate={todayDate}
      serverNowMs={serverNowMs}
      initialOverview={initialOverview}
      initialHeatmap={initialHeatmap}
    />
  );
}
