import Link from "next/link";
import { Users, BookOpen, FileSpreadsheet, FileText, ArrowRight, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { Card } from "@/components/ui/card";

export default async function TeacherDashboard() {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);

  const teacher = await prisma.teacher.findUnique({
    where: { id: teacherId },
    select: { departmentId: true, department: { select: { name: true } } },
  });

  const deptId = teacher?.departmentId ?? null;

  const [
    classCount,
    studentCount,
    ownBankCount,
    sharedBankCount,
    ownPaperCount,
    savedPaperCount,
    activeExamCount,
    recentExams,
  ] = await Promise.all([
    prisma.class.count({ where: { teachers: { some: { teacherId } } } }),
    prisma.student.count({
      where: {
        deletedAt: null,
        enrollments: { some: { class: { teachers: { some: { teacherId } } } } },
      },
    }),
    prisma.questionBank.count({ where: { createdBy: teacherId } }),
    deptId
      ? prisma.questionBank.count({
          where: { departmentId: deptId, visibility: "DEPARTMENT", createdBy: { not: teacherId } },
        })
      : Promise.resolve(0),
    prisma.paper.count({ where: { createdBy: teacherId, deletedAt: null } }),
    prisma.teacherSavedPaper.count({
      where: {
        teacherId,
        paper: {
          deletedAt: null,
          visibility: "DEPARTMENT",
          ...(deptId ? { departmentId: deptId } : {}),
          createdBy: { not: teacherId },
        },
      },
    }),
    prisma.exam.count({
      where: {
        createdBy: teacherId,
        deletedAt: null,
        OR: [{ deadline: null }, { deadline: { gt: new Date() } }],
      },
    }),
    prisma.exam.findMany({
      where: { createdBy: teacherId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5,
      include: {
        subjectRef: { select: { name: true } },
        classes: { include: { class: { select: { name: true } } } },
        _count: { select: { attempts: true } },
      },
    }),
  ]);

  const stats = [
    {
      label: "我的班级 / 学生",
      value: `${classCount} / ${studentCount}`,
      sub: "授课班级与在籍学生",
      icon: Users,
      href: "/teacher/classes",
    },
    {
      label: "题库资源",
      value: ownBankCount,
      sub: `自建 ${ownBankCount} 个 · 系部共享 ${sharedBankCount} 个`,
      icon: BookOpen,
      href: "/teacher/banks",
    },
    {
      label: "标准试卷",
      value: ownPaperCount,
      sub: `自建 ${ownPaperCount} 份 · 收藏 ${savedPaperCount} 份`,
      icon: FileSpreadsheet,
      href: "/teacher/papers",
    },
    {
      label: "进行中考试 / 练习",
      value: activeExamCount,
      sub: "查看考务安排与成绩统计",
      icon: FileText,
      href: "/teacher/exams",
    },
  ];

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-widest text-primary">
            教师工作台{teacher?.department?.name ? ` · ${teacher.department.name}` : ""}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">
            你好，{session.user.name}
          </h1>
          <p className="text-sm text-on-surface-variant">
            高效维护系部共享题库、备课标准试卷与班级练测。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/teacher/banks"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-medium text-on-surface transition hover:bg-surface-container"
          >
            <BookOpen className="size-4" />
            新建题库
          </Link>
          <Link
            href="/teacher/papers/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-medium text-on-surface transition hover:bg-surface-container"
          >
            <FileSpreadsheet className="size-4" />
            进入试卷库备卷
          </Link>
          <Link
            href="/teacher/exams/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary transition hover:bg-primary/90"
          >
            <Plus className="size-4" />
            快速组卷发练习
          </Link>
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link key={s.label} href={s.href} className="block">
              <Card className="h-full p-5 transition hover:-translate-y-0.5 hover:shadow-[0_10px_36px_rgba(0,91,193,0.10)]">
                <div className="flex items-center justify-between">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Icon className="size-5" />
                  </div>
                  <ArrowRight className="size-4 text-on-surface-variant/50" />
                </div>
                <p className="mt-4 text-3xl font-bold tracking-tight tabular-nums text-on-surface">
                  {s.value}
                </p>
                <p className="mt-1 text-sm font-medium text-on-surface">{s.label}</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{s.sub}</p>
              </Card>
            </Link>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-on-surface">近期考试与练习动态</h2>
          <Link href="/teacher/exams" className="text-sm font-medium text-primary hover:underline">
            查看全部
          </Link>
        </div>
        {recentExams.length === 0 ? (
          <Card className="p-6 text-sm text-on-surface-variant">
            尚未发布考试或练习，点击右上角「快速组卷发练习」开始。
          </Card>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
            {recentExams.map((e) => (
              <div
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/40 px-5 py-3.5 last:border-b-0"
              >
                <div className="min-w-0">
                  <Link
                    href={`/teacher/exams/${e.id}`}
                    className="font-medium text-on-surface hover:text-primary"
                  >
                    {e.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {e.type === "EXAM" ? "考试" : "练习"}
                    {e.subjectRef?.name ? ` · ${e.subjectRef.name}` : ""}
                    {` · ${e.classes.map((c) => c.class.name).join("、") || "未关联班级"}`}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="tabular-nums text-on-surface-variant">
                    {e._count.attempts} 人次作答
                  </span>
                  <Link
                    href={`/teacher/exams/${e.id}/stats`}
                    className="rounded-lg border border-outline-variant px-2.5 py-1 font-medium text-on-surface hover:bg-surface-container"
                  >
                    统计
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
