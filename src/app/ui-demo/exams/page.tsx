import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { ExamsDemoWorkspace } from "@/components/ui-demo/exams/exams-demo-workspace";
import type { ExamSummary } from "@/components/ui-demo/exams/types";

export const metadata = {
  title: "考试管理（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoExamsPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [examRows, classRows, subjectRows, teacherMeta] = await Promise.all([
    prisma.exam.findMany({
      where: { createdBy: teacher.id },
      orderBy: { createdAt: "desc" },
      include: {
        subjectRef: { select: { id: true, name: true, color: true } },
        paper: { select: { id: true, name: true } },
        _count: { select: { examQuestions: true, attempts: true } },
        classes: { include: { class: { select: { id: true, name: true } } } },
      },
    }),
    prisma.classTeacher.findMany({
      where: { teacherId: teacher.id },
      select: { class: { select: { id: true, name: true } } },
      orderBy: { class: { name: "asc" } },
    }),
    teacher.departmentId
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve([]),
    prisma.teacher.findUnique({
      where: { id: teacher.id },
      select: { name: true, username: true, isAdmin: true },
    }),
  ]);

  const exams: ExamSummary[] = examRows.map((e) => {
    const subjectName = e.subjectRef?.name ?? null;
    return {
      id: e.id,
      name: e.name,
      type: e.type as "EXAM" | "PRACTICE",
      subjectId: e.subjectId,
      subject: subjectName,
      subjectColor: e.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      paperId: e.paperId,
      paperName: e.paper?.name ?? null,
      allowRepeat: e.allowRepeat,
      repeatLimit: e.repeatLimit,
      deadline: e.deadline?.toISOString() ?? null,
      timeLimitSec: e.timeLimitSec,
      questionCount: e._count.examQuestions,
      attemptCount: e._count.attempts,
      classes: e.classes.map((ec) => ({ id: ec.class.id, name: ec.class.name })),
      createdAt: e.createdAt.toISOString(),
      deletedAt: e.deletedAt?.toISOString() ?? null,
    };
  });

  return (
    <ExamsDemoWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      initialExams={exams}
      classes={classRows.map((c) => c.class)}
      subjects={subjectRows.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
      }))}
      serverNowIso={new Date().toISOString()}
    />
  );
}
