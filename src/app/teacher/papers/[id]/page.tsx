import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  canChangeResourceSubject,
  canReadRole,
  canWriteRole,
  getTeacherShellMeta,
  resolveResourceAccessRole,
} from "@/lib/teacher-access";
import { loadComposerBanks, loadTeacherActiveSubjects } from "@/lib/teacher-resources";
import { PaperDetailWorkspace } from "@/components/teacher/papers/paper-detail-workspace";
import type { QType } from "@/lib/question";

export const metadata = {
  title: "试卷详情 · 无锡旅游商贸助学宝",
};

export default async function TeacherPaperDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) notFound();

  const paperId = Number((await params).id);
  if (!Number.isInteger(paperId) || paperId <= 0) notFound();

  const paper = await prisma.paper.findUnique({
    where: { id: paperId },
    include: {
      teacher: { select: { name: true, department: { select: { name: true } } } },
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
      questions: { orderBy: { order: "asc" } },
      members: {
        orderBy: [{ role: "asc" }, { createdAt: "asc" }],
        select: {
          teacherId: true,
          role: true,
          teacher: { select: { name: true, department: { select: { name: true } } } },
        },
      },
      departmentShares: {
        orderBy: { createdAt: "asc" },
        select: {
          departmentId: true,
          department: { select: { name: true } },
        },
      },
      _count: { select: { exams: true } },
    },
  });
  if (!paper || paper.deletedAt) notFound();

  const accessRole = resolveResourceAccessRole(teacher, {
    createdBy: paper.createdBy,
    departmentId: paper.departmentId,
    deletedAt: paper.deletedAt,
    members: paper.members,
    departmentShares: paper.departmentShares,
  });
  if (!canReadRole(accessRole)) notFound();

  const isOwner = accessRole === "OWNER";
  const canWrite = canWriteRole(accessRole);
  const canChangeSubject = canChangeResourceSubject(teacher, paper, accessRole);

  const extraSubjects = paper.subjectRef
    ? [
        {
          id: paper.subjectRef.id,
          name: paper.subjectRef.name,
          color: paper.subjectRef.color,
          departmentId: paper.subjectRef.departmentId,
          departmentName: paper.subjectRef.department.name,
          sortOrder: paper.subjectRef.sortOrder,
        },
      ]
    : [];

  const [savedRecord, subjects, composerBanks] = await Promise.all([
    isOwner
      ? Promise.resolve(null)
      : prisma.teacherSavedPaper.findUnique({
          where: { teacherId_paperId: { teacherId: teacher.id, paperId } },
        }),
    canChangeSubject
      ? loadTeacherActiveSubjects(teacher, {
          ownDepartmentOnly: !isOwner,
          extraSubjects,
        })
      : Promise.resolve([]),
    canWrite ? loadComposerBanks(teacher) : Promise.resolve([]),
  ]);

  const blueprint = paper.blueprint as { bankIds?: number[] } | null;
  const blueprintBankIds = Array.isArray(blueprint?.bankIds) ? blueprint.bankIds : [];

  return (
    <PaperDetailWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      initialPaper={{
        id: paper.id,
        name: paper.name,
        description: paper.description,
        subjectId: paper.subjectId,
        subject: paper.subjectRef?.name ?? null,
        isOwner,
        accessRole: accessRole === "NONE" ? "DEPARTMENT" : accessRole,
        canWrite,
        canChangeSubject,
        isSaved: Boolean(savedRecord),
        ownerName: paper.teacher.name,
        ownerDepartmentName: paper.teacher.department?.name ?? null,
        membersPreview: paper.members.map((m) => ({
          teacherId: m.teacherId,
          name: m.teacher.name,
          departmentName: m.teacher.department?.name ?? null,
          role: m.role,
        })),
        departmentShareNames: paper.departmentShares.map((d) => d.department.name),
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
      subjects={subjects}
      readableBanks={composerBanks.map((b) => ({
        id: b.id,
        name: b.name,
        subject: b.subject,
        questionCount: b.questionCount,
      }))}
    />
  );
}
