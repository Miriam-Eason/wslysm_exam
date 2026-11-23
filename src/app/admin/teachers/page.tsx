import { Search } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { TeacherTable } from "@/components/admin/teachers/teacher-table";

export const metadata = { title: "教师账号管理 · 无锡旅游商贸助考宝" };

export default async function AdminTeachersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; dept?: string }>;
}) {
  const session = await requireRole("admin");
  const currentUserId = Number(session.user.id);

  const { q, dept } = await searchParams;
  const query = q?.trim();
  const deptId = dept && dept !== "none" ? Number(dept) : null;

  const where: Prisma.TeacherWhereInput = {
    ...(query ? { OR: [{ username: { contains: query } }, { name: { contains: query } }] } : {}),
    ...(dept === "none"
      ? { departmentId: null }
      : deptId && Number.isInteger(deptId)
        ? { departmentId: deptId }
        : {}),
  };

  const [rows, departments] = await Promise.all([
    prisma.teacher.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        department: { select: { id: true, name: true } },
        _count: { select: { classes: true, teaching: true, questionBanks: true, exams: true } },
      },
    }),
    prisma.department.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  const teachers = rows.map((t) => ({
    id: t.id,
    username: t.username,
    name: t.name,
    isAdmin: t.isAdmin,
    departmentId: t.departmentId,
    departmentName: t.department?.name ?? null,
    classCount: t._count.classes,
    teachingCount: t._count.teaching,
    bankCount: t._count.questionBanks,
    examCount: t._count.exams,
  }));

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">教师账号管理</h1>
        <p className="text-sm text-on-surface-variant">
          共 {teachers.length} 个账号；可新建教师 / 超管账号，或勾选教师批量划转系部。
        </p>
      </header>

      <form action="/admin/teachers" method="get" className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
          <input
            type="text"
            name="q"
            defaultValue={query}
            placeholder="搜索账号或姓名"
            className="flex h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest pl-9 pr-3 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant/60 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
          />
        </div>
        <select
          name="dept"
          defaultValue={dept ?? ""}
          className="h-10 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface outline-none focus:border-primary"
        >
          <option value="">全部系部</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
          <option value="none">未分配系部</option>
        </select>
        <button
          type="submit"
          className="inline-flex h-10 items-center rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-medium text-on-surface hover:bg-surface-container"
        >
          筛选
        </button>
      </form>

      <TeacherTable teachers={teachers} departments={departments} currentUserId={currentUserId} />
    </div>
  );
}
