import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { subjectColorForName } from "@/lib/teacher-access";
import { DepartmentsClient } from "@/components/admin/departments/departments-client";

export const metadata = { title: "系部与科目管理 · 无锡旅游商贸助考宝" };

export default async function AdminDepartmentsPage() {
  await requireRole("admin");

  const [departments, subjects] = await Promise.all([
    prisma.department.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      include: {
        _count: {
          select: {
            teachers: true,
            subjects: true,
            banks: true,
            papers: { where: { deletedAt: null } },
          },
        },
      },
    }),
    prisma.subject.findMany({
      orderBy: [{ departmentId: "asc" }, { sortOrder: "asc" }, { id: "asc" }],
      include: {
        department: { select: { name: true } },
        _count: {
          select: {
            banks: true,
            papers: { where: { deletedAt: null } },
            exams: { where: { deletedAt: null } },
          },
        },
      },
    }),
  ]);

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">系部与科目管理</h1>
        <p className="text-sm text-on-surface-variant">
          维护系部归属与全校科目字典，并支持将教师自建产生的同义科目合并归口。
        </p>
      </header>

      <DepartmentsClient
        departments={departments.map((d) => ({
          id: d.id,
          name: d.name,
          sortOrder: d.sortOrder,
          teacherCount: d._count.teachers,
          subjectCount: d._count.subjects,
          bankCount: d._count.banks,
          paperCount: d._count.papers,
        }))}
        subjects={subjects.map((s) => ({
          id: s.id,
          departmentId: s.departmentId,
          departmentName: s.department.name,
          name: s.name,
          color: s.color ?? subjectColorForName(s.name),
          sortOrder: s.sortOrder,
          bankCount: s._count.banks,
          paperCount: s._count.papers,
          examCount: s._count.exams,
        }))}
      />
    </div>
  );
}
