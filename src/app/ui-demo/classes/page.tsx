import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { ClassesDemoWorkspace } from "@/components/ui-demo/classes/classes-demo-workspace";
import type { MyClassSummary, SchoolClassSummary } from "@/components/ui-demo/classes/types";

export const metadata = {
  title: "班级管理（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoClassesPage() {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const [myRows, schoolRows, teacherMeta] = await Promise.all([
    prisma.class.findMany({
      where: { teachers: { some: { teacherId } } },
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { enrollments: true } },
        teacher: { select: { name: true } },
      },
    }),
    prisma.class.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: { select: { enrollments: true } },
        teacher: { select: { name: true } },
        teachers: { where: { teacherId }, select: { teacherId: true } },
      },
    }),
    prisma.teacher.findUnique({
      where: { id: teacherId },
      select: { name: true, username: true, isAdmin: true },
    }),
  ]);

  const myClasses: MyClassSummary[] = myRows.map((c) => ({
    id: c.id,
    name: c.name,
    studentCount: c._count.enrollments,
    creatorName: c.teacher.name,
    isCreator: c.teacherId === teacherId,
  }));

  const schoolClasses: SchoolClassSummary[] = schoolRows.map((c) => ({
    id: c.id,
    name: c.name,
    studentCount: c._count.enrollments,
    creatorName: c.teacher.name,
    teaching: c.teachers.length > 0,
  }));

  return (
    <ClassesDemoWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      initialMyClasses={myClasses}
      initialSchoolClasses={schoolClasses}
    />
  );
}
