import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getExamStats } from "@/lib/stats";
import { canReadRole, getPaperAccessRole, getTeacherShellMeta } from "@/lib/teacher-access";
import { ExamStatsWorkspace } from "@/components/teacher/exams/exam-stats-workspace";

export const metadata = {
  title: "成绩统计 · 无锡旅游商贸助学宝",
};

export default async function TeacherExamStatsPage({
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
        closedAt: true,
        deletedAt: true,
        paperId: true,
      },
    }),
    getTeacherShellMeta(teacherId),
  ]);
  if (!exam) notFound();

  let paperId: number | null = null;
  if (exam.paperId && teacherMeta) {
    const paperAccess = await getPaperAccessRole(prisma, teacherMeta, exam.paperId);
    if (paperAccess && canReadRole(paperAccess.role)) {
      paperId = paperAccess.paper.id;
    }
  }

  const stats = await getExamStats(examId, parsedClassId, { wrongOnly: true });

  return (
    <ExamStatsWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      userDepartmentName={teacherMeta?.departmentName ?? null}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      exam={{
        id: exam.id,
        name: exam.name,
        type: exam.type as "EXAM" | "PRACTICE",
        deadline: exam.deadline?.toISOString() ?? null,
        closedAt: exam.closedAt?.toISOString() ?? null,
        isArchived: Boolean(exam.deletedAt),
        paperId,
      }}
      initialStats={stats}
      serverNowIso={new Date().toISOString()}
    />
  );
}
