import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { canReadPaper, getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { PaperDetailWorkspace } from "@/components/ui-demo/papers/paper-detail-workspace";
import type { QType } from "@/lib/question";

export const metadata = {
  title: "试卷详情（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoPaperDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) notFound();

  const paperId = Number((await params).id);
  if (!Number.isInteger(paperId) || paperId <= 0) notFound();

  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: {
      teacher: { select: { name: true } },
      subjectRef: { select: { name: true } },
      questions: { orderBy: { order: "asc" } },
      _count: { select: { exams: true } },
    },
  });
  if (!paper || paper.deletedAt || !canReadPaper(teacher, paper)) notFound();

  const isOwner = paper.createdBy === teacher.id;

  const [savedRecord, subjects, ownBanks, savedBankRows, teacherMeta] = await Promise.all([
    isOwner
      ? Promise.resolve(null)
      : prisma.teacherSavedPaper.findUnique({
          where: { teacherId_paperId: { teacherId: teacher.id, paperId } },
        }),
    teacher.departmentId
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve([]),
    isOwner
      ? prisma.questionBank.findMany({
          where: { createdBy: teacher.id },
          orderBy: { updatedAt: "desc" },
          include: {
            subjectRef: { select: { name: true } },
            _count: { select: { questions: true } },
          },
        })
      : Promise.resolve([]),
    isOwner
      ? prisma.teacherSavedBank.findMany({
          where: {
            teacherId: teacher.id,
            bank: {
              visibility: "DEPARTMENT",
              ...(teacher.departmentId ? { departmentId: teacher.departmentId } : {}),
              createdBy: { not: teacher.id },
            },
          },
          include: {
            bank: {
              include: {
                subjectRef: { select: { name: true } },
                _count: { select: { questions: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.teacher.findUnique({
      where: { id: teacher.id },
      select: { name: true, username: true, isAdmin: true },
    }),
  ]);

  const blueprint = paper.blueprint as { bankIds?: number[] } | null;
  const blueprintBankIds = Array.isArray(blueprint?.bankIds) ? blueprint.bankIds : [];

  const readableBanks = [
    ...ownBanks.map((b) => ({
      id: b.id,
      name: b.name,
      subject: b.subjectRef?.name ?? b.subject ?? null,
      questionCount: b._count.questions,
    })),
    ...savedBankRows.map((s) => ({
      id: s.bank.id,
      name: s.bank.name,
      subject: s.bank.subjectRef?.name ?? s.bank.subject ?? null,
      questionCount: s.bank._count.questions,
    })),
  ];

  return (
    <PaperDetailWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={teacherMeta?.isAdmin ?? session.user.isAdmin ?? false}
      initialPaper={{
        id: paper.id,
        name: paper.name,
        description: paper.description,
        subjectId: paper.subjectId,
        subject: paper.subjectRef?.name ?? null,
        visibility: paper.visibility,
        isOwner,
        isSaved: Boolean(savedRecord),
        ownerName: paper.teacher.name,
        publishedCount: paper._count.exams,
        blueprintBankIds,
        questions: paper.questions.map((q) => ({
          clientKey: `pq-${q.id}`,
          id: q.id,
          sourceId: q.sourceId,
          sourceBankId: q.sourceBankId,
          sourceBankName: q.sourceBankName,
          order: q.order,
          score: q.score,
          type: q.type as QType,
          stem: q.stem,
          analysis: q.analysis,
        })),
      }}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
      }))}
      readableBanks={readableBanks}
    />
  );
}
