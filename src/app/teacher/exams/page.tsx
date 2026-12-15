import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherShellMeta, subjectColorForName } from "@/lib/teacher-access";
import { formatSubjectOptions } from "@/lib/teacher-resources";
import { ExamsWorkspace } from "@/components/teacher/exams/exams-workspace";
import type { ExamSummary } from "@/components/teacher/exams/types";

export const metadata = {
  title: "考试管理 · 无锡旅游商贸助学宝",
};

export default async function TeacherExamsPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) return null;

  const [examRows, classRows] = await Promise.all([
    prisma.exam.findMany({
      where: { createdBy: teacher.id },
      orderBy: { createdAt: "desc" },
      include: {
        subjectRef: {
          select: {
            id: true,
            name: true,
            color: true,
            departmentId: true,
            sortOrder: true,
            department: { select: { name: true } },
          },
        },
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
  ]);

  const examIds = examRows.map((e) => e.id);
  const inProgressRows =
    examIds.length > 0
      ? await prisma.attempt.groupBy({
          by: ["examId"],
          where: {
            examId: { in: examIds },
            status: "IN_PROGRESS",
            student: { deletedAt: null },
          },
          _count: { _all: true },
        })
      : [];
  const inProgressMap = new Map(inProgressRows.map((r) => [r.examId, r._count._all]));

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
      closedAt: e.closedAt?.toISOString() ?? null,
      timeLimitSec: e.timeLimitSec,
      questionCount: e._count.examQuestions,
      attemptCount: e._count.attempts,
      inProgressCount: inProgressMap.get(e.id) ?? 0,
      classes: e.classes.map((ec) => ({ id: ec.class.id, name: ec.class.name })),
      createdAt: e.createdAt.toISOString(),
      deletedAt: e.deletedAt?.toISOString() ?? null,
    };
  });

  const usedSubjects = examRows
    .map((e) => e.subjectRef)
    .filter((s): s is NonNullable<typeof s> => s !== null)
    .map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      departmentId: s.departmentId,
      departmentName: s.department.name,
      sortOrder: s.sortOrder,
    }));

  return (
    <ExamsWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      initialExams={exams}
      classes={classRows.map((c) => c.class)}
      subjects={formatSubjectOptions(usedSubjects, teacher.departmentId, true)}
      serverNowIso={new Date().toISOString()}
    />
  );
}
