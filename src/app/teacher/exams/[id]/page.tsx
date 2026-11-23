import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { ExamDetail } from "@/components/teacher/exams/exam-detail";

export const metadata = { title: "试卷详情 · 无锡旅游商贸助考宝" };

export default async function ExamDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) notFound();

  const { id } = await params;
  const examId = Number(id);
  if (!Number.isFinite(examId)) notFound();

  // 允许查看已下架考试（deletedAt 不限）
  const exam = await prisma.exam.findFirst({
    where: { id: examId, createdBy: teacher.id },
    include: {
      subjectRef: { select: { name: true } },
      paper: { select: { id: true, name: true } },
      examQuestions: { orderBy: { order: "asc" } },
      classes: { include: { class: { select: { id: true, name: true } } } },
      _count: { select: { attempts: true } },
    },
  });
  if (!exam) notFound();

  const examClassIds = exam.classes.map((ec) => ec.class.id);

  const [attemptStudents, teachingClasses, subjects] = await Promise.all([
    examClassIds.length
      ? prisma.attempt.findMany({
          where: { examId: exam.id },
          select: {
            student: {
              select: {
                enrollments: {
                  where: { classId: { in: examClassIds } },
                  select: { classId: true },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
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
  ]);

  const lockedSet = new Set<number>();
  for (const a of attemptStudents) {
    for (const en of a.student.enrollments) lockedSet.add(en.classId);
  }

  const data = {
    id: exam.id,
    name: exam.name,
    type: exam.type as "EXAM" | "PRACTICE",
    subjectId: exam.subjectId,
    subject: exam.subjectRef?.name ?? null,
    paperId: exam.paperId,
    paperName: exam.paper?.name ?? null,
    allowRepeat: exam.allowRepeat,
    repeatLimit: exam.repeatLimit,
    deadline: exam.deadline?.toISOString() ?? null,
    timeLimitSec: exam.timeLimitSec,
    shuffleQuestions: exam.shuffleQuestions,
    shuffleOptions: exam.shuffleOptions,
    attemptCount: exam._count.attempts,
    classes: exam.classes.map((ec) => ({ id: ec.class.id, name: ec.class.name })),
    lockedClassIds: [...lockedSet],
    questions: exam.examQuestions.map((q) => ({
      id: q.id,
      order: q.order,
      score: q.score,
      type: q.type as string,
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      analysis: q.analysis,
      sourceId: q.sourceId,
      sourceBankName: q.sourceBankName,
    })),
    createdAt: exam.createdAt.toISOString(),
    deletedAt: exam.deletedAt?.toISOString() ?? null,
  };

  return (
    <div className="flex flex-col gap-7">
      <ExamDetail
        exam={data}
        allClasses={teachingClasses.map((tc) => tc.class)}
        subjects={subjects.map((s) => ({
          id: s.id,
          name: s.name,
          color: s.color ?? subjectColorForName(s.name),
        }))}
      />
    </div>
  );
}
