import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getExamStats } from "@/lib/stats";
import { canReadPaper } from "@/lib/teacher-access";
import { ExamStatsWorkspace } from "@/components/ui-demo/exams/exam-stats-workspace";

export const metadata = {
  title: "成绩统计（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoExamStatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ classId?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacherId = Number(session.user.id);
  const { id } = await params;
  const { classId: classIdRaw } = await searchParams;
  const examId = Number(id);
  if (!Number.isInteger(examId) || examId <= 0) notFound();

  const parsedClassId = classIdRaw && /^\d+$/.test(classIdRaw) ? Number(classIdRaw) : undefined;

  const [exam, teacherMeta] = await Promise.all([
    prisma.exam.findFirst({
      where: { id: examId, createdBy: teacherId },
      select: {
        id: true,
        name: true,
        type: true,
        deadline: true,
        deletedAt: true,
        paper: {
          select: {
            id: true,
            createdBy: true,
            departmentId: true,
            visibility: true,
            deletedAt: true,
          },
        },
      },
    }),
    prisma.teacher.findUnique({
      where: { id: teacherId },
      select: { name: true, username: true, isAdmin: true, departmentId: true },
    }),
  ]);
  if (!exam) notFound();

  const paperId =
    exam.paper &&
    canReadPaper(
      { id: teacherId, departmentId: teacherMeta?.departmentId ?? null },
      exam.paper,
    )
      ? exam.paper.id
      : null;

  const stats = await getExamStats(examId, parsedClassId, { wrongOnly: true });

  return (
    <ExamStatsWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      exam={{
        id: exam.id,
        name: exam.name,
        type: exam.type as "EXAM" | "PRACTICE",
        deadline: exam.deadline?.toISOString() ?? null,
        isArchived: Boolean(exam.deletedAt),
        paperId,
      }}
      initialStats={stats}
    />
  );
}
