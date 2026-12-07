import Link from "next/link";
import {
  Building2,
  GraduationCap,
  Users,
  BookOpen,
  FileSpreadsheet,
  FileText,
  Database,
  ArrowRight,
} from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";

export default async function AdminHome() {
  const session = await requireRole("admin");

  const [deptCount, subjectCount, teacherCount, studentCount, classCount, bankCount, paperCount, examCount, departments] =
    await Promise.all([
      prisma.department.count(),
      prisma.subject.count(),
      prisma.teacher.count(),
      prisma.student.count({ where: { deletedAt: null } }),
      prisma.class.count(),
      prisma.questionBank.count(),
      prisma.paper.count({ where: { deletedAt: null } }),
      prisma.exam.count({ where: { deletedAt: null } }),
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
    ]);

  const stats = [
    { label: "系部 / 科目", value: `${deptCount} / ${subjectCount}`, icon: Building2, href: "/admin/departments" },
    { label: "教师账号", value: teacherCount, icon: GraduationCap, href: "/admin/teachers" },
    { label: "学生账号", value: studentCount, icon: Users, href: "/admin/students" },
    { label: "班级", value: classCount, icon: Database, href: "/admin/browse?tab=classes" },
    { label: "题库", value: bankCount, icon: BookOpen, href: "/admin/browse?tab=banks" },
    { label: "标准试卷", value: paperCount, icon: FileSpreadsheet, href: "/admin/browse?tab=papers" },
    { label: "考试 / 练习", value: examCount, icon: FileText, href: "/admin/browse?tab=exams" },
  ];

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold uppercase tracking-widest text-primary">超管控制台</span>
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">你好，{session.user.name}</h1>
        <p className="text-sm text-on-surface-variant">
          管理全校系部与科目字典、教师/学生账号，并全局只读审计教学与考务资源。
        </p>
      </header>

      <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.label} href={s.href} prefetch={false} className="block">
              <Card className="h-full p-4 transition hover:-translate-y-0.5 hover:shadow-[0_10px_36px_rgba(0,91,193,0.10)]">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Icon className="size-4" />
                  </div>
                  <ArrowRight className="size-4 text-on-surface-variant/50" />
                </div>
                <p className="mt-3.5 text-2xl font-bold tracking-tight tabular-nums text-on-surface">
                  {s.value}
                </p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{s.label}</p>
              </Card>
            </Link>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">各系部资源分布</h2>
          <Link href="/admin/departments" prefetch={false} className="text-sm font-medium text-primary hover:underline">
            前往系部与科目治理
          </Link>
        </div>
        {departments.length === 0 ? (
          <Card className="p-6 text-sm text-on-surface-variant">暂无系部，请先在「系部与科目」中创建。</Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((d) => (
              <Card key={d.id} className="p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-on-surface">{d.name}</h3>
                  <span className="rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-medium text-primary">
                    {d._count.teachers} 名教师
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-surface-container-low p-3 text-center">
                  <div>
                    <p className="text-lg font-bold tabular-nums text-on-surface">{d._count.subjects}</p>
                    <p className="text-[11px] text-on-surface-variant">科目</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold tabular-nums text-on-surface">{d._count.banks}</p>
                    <p className="text-[11px] text-on-surface-variant">题库</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold tabular-nums text-on-surface">{d._count.papers}</p>
                    <p className="text-[11px] text-on-surface-variant">试卷</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-on-surface">系部与科目治理</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            维护系部字典与全校科目，将同义科目合并迁移至同一标准科目。
          </p>
          <div className="mt-4">
            <Link
              href="/admin/departments"
              prefetch={false}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-on-primary transition hover:bg-primary/90"
            >
              <Building2 className="size-4" />
              系部与科目
            </Link>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-on-surface">教师与系部划转</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            管理教师账号与超管授权，支持批量划转系部并同步迁移题库与试卷。
          </p>
          <div className="mt-4">
            <Link
              href="/admin/teachers"
              prefetch={false}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-on-primary transition hover:bg-primary/90"
            >
              <GraduationCap className="size-4" />
              教师账号
            </Link>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-on-surface">学生账号管理</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            新建、编辑或停用学生账号，重置密码或批量导入学生花名册。
          </p>
          <div className="mt-4">
            <Link
              href="/admin/students"
              prefetch={false}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-on-primary transition hover:bg-primary/90"
            >
              <Users className="size-4" />
              学生账号
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
