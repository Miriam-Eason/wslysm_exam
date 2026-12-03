import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { loadClassForTeacher } from "@/lib/class-access";
import { prisma } from "@/lib/prisma";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import { ClassDetailWorkspace } from "@/components/teacher/classes/class-detail-workspace";

export const metadata = {
  title: "班级名单 · 无锡旅游商贸助学宝",
};

export default async function TeacherClassDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const { id } = await params;
  const classId = Number(id);
  if (!Number.isInteger(classId) || classId <= 0) notFound();

  const cls = await loadClassForTeacher(classId, teacherId);
  if (!cls || !cls.teaches) notFound();

  const [enrollments, teacherMeta] = await Promise.all([
    prisma.enrollment.findMany({
      where: { classId, student: { deletedAt: null } },
      orderBy: { student: { studentNo: "asc" } },
      select: { student: { select: { id: true, studentNo: true, name: true } } },
    }),
    getTeacherShellMeta(teacherId),
  ]);

  const serverNowMs = new Date().getTime();

  return (
    <ClassDetailWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      userDepartmentName={teacherMeta?.departmentName ?? null}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      classMeta={{
        id: cls.id,
        name: cls.name,
        isCreator: cls.isCreator,
      }}
      students={enrollments.map((e) => e.student)}
      serverNowMs={serverNowMs}
    />
  );
}
