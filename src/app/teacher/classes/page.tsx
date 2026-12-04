import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import { ClassesWorkspace } from "@/components/teacher/classes/classes-workspace";
import type { MyClassSummary, SchoolClassSummary } from "@/components/teacher/classes/types";

export const metadata = {
  title: "班级管理 · 无锡旅游商贸助学宝",
};

export default async function TeacherClassesPage() {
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
    getTeacherShellMeta(teacherId),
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
    <ClassesWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      userDepartmentName={teacherMeta?.departmentName ?? null}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      initialMyClasses={myClasses}
      initialSchoolClasses={schoolClasses}
    />
  );
}
