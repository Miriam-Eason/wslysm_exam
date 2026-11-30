import Link from "next/link";
import { Activity } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MonitorClient } from "@/components/teacher/monitor/monitor-client";
import { toShanghaiDateStr } from "@/lib/teacher-monitor";

export const metadata = { title: "学情监控 · 无锡旅游商贸助考宝" };

export default async function TeacherMonitorPage({
  searchParams,
}: {
  searchParams: Promise<{ classId?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const classes = await prisma.class.findMany({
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
  });

  const sp = await searchParams;
  const requestedId = Number(sp.classId);
  const initialClassId =
    Number.isInteger(requestedId) && classes.some((c) => c.id === requestedId)
      ? requestedId
      : (classes[0]?.id ?? null);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">学情监控</h1>
        <p className="text-sm text-on-surface-variant">
          查看授课班级各课程的当日学习情况、答题时间段分布及学生练习与自主刷题明细。
        </p>
      </header>

      {classes.length === 0 || initialClassId === null ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-surface-container-high text-on-surface-variant">
            <Activity className="size-7" />
          </div>
          <h3 className="text-lg font-semibold text-on-surface">暂无授课班级</h3>
          <p className="max-w-sm text-sm text-on-surface-variant">
            请先在班级管理中创建班级或加入已有的授课班级。
          </p>
          <Button asChild className="mt-1">
            <Link href="/teacher/classes">前往班级管理</Link>
          </Button>
        </Card>
      ) : (
        <MonitorClient
          classes={classes.map((c) => ({
            id: c.id,
            name: c.name,
            studentCount: c._count.enrollments,
          }))}
          initialClassId={initialClassId}
          todayDate={toShanghaiDateStr(new Date())}
        />
      )}
    </div>
  );
}
