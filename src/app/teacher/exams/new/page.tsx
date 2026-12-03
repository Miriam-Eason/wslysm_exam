import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  buildSharedPaperWhere,
  canReadRole,
  getPaperAccessRole,
  getTeacherShellMeta,
  subjectColorForName,
} from "@/lib/teacher-access";
import { loadComposerBanks } from "@/lib/teacher-resources";
import { NewExamWorkspace } from "@/components/teacher/exams/new-exam-workspace";
import type {
  WizardClassOption,
  WizardPaperOption,
} from "@/components/teacher/exams/types";

export const metadata = {
  title: "新建考试 · 无锡旅游商贸助学宝",
};

export default async function TeacherNewExamPage({
  searchParams,
}: {
  searchParams: Promise<{ paperId?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) return null;

  const sp = await searchParams;
  const rawPaperId = sp.paperId ? Number(sp.paperId) : null;
  const preselectId =
    rawPaperId && Number.isInteger(rawPaperId) && rawPaperId > 0 ? rawPaperId : null;

  const sharedPaperWhere = buildSharedPaperWhere(teacher);

  const [banks, ownPapers, savedPaperRows, classRows, subjects] = await Promise.all([
    loadComposerBanks(teacher),
    prisma.paper.findMany({
      where: { createdBy: teacher.id, deletedAt: null },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: { name: true, color: true } },
        teacher: { select: { name: true } },
        questions: { select: { score: true } },
      },
    }),
    prisma.teacherSavedPaper.findMany({
      where: {
        teacherId: teacher.id,
        paper: sharedPaperWhere,
      },
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
      include: {
        paper: {
          include: {
            subjectRef: { select: { name: true, color: true } },
            teacher: { select: { name: true } },
            questions: { select: { score: true } },
          },
        },
      },
    }),
    prisma.classTeacher.findMany({
      where: { teacherId: teacher.id },
      include: {
        class: {
          include: { _count: { select: { enrollments: true } } },
        },
      },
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

  const papers: WizardPaperOption[] = [
    ...ownPapers.map((p) => {
      const subjectName = p.subjectRef?.name ?? null;
      return {
        id: p.id,
        name: p.name,
        subjectId: p.subjectId,
        subject: subjectName,
        subjectColor: p.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        ownerName: p.teacher.name,
        origin: "own" as const,
        questionCount: p.questions.length,
        totalScore: Math.round(p.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
      };
    }),
    ...savedPaperRows.map((s) => {
      const p = s.paper;
      const subjectName = p.subjectRef?.name ?? null;
      return {
        id: p.id,
        name: p.name,
        subjectId: p.subjectId,
        subject: subjectName,
        subjectColor: p.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        ownerName: p.teacher.name,
        origin: "saved" as const,
        questionCount: p.questions.length,
        totalScore: Math.round(p.questions.reduce((st, q) => st + q.score, 0) * 100) / 100,
      };
    }),
  ];

  // 若通过分享试卷详情直接点「发布考试」，即便尚未收藏，只要有读权限也纳入预选列表
  if (preselectId && !papers.some((p) => p.id === preselectId)) {
    const paperAccess = await getPaperAccessRole(prisma, teacher, preselectId);
    if (paperAccess && canReadRole(paperAccess.role)) {
      const sharedPaper = await prisma.paper.findUnique({
        where: { id: preselectId },
        include: {
          subjectRef: { select: { name: true, color: true } },
          teacher: { select: { name: true } },
          questions: { select: { score: true } },
        },
      });
      if (sharedPaper && !sharedPaper.deletedAt) {
        const subjectName = sharedPaper.subjectRef?.name ?? null;
        papers.unshift({
          id: sharedPaper.id,
          name: sharedPaper.name,
          subjectId: sharedPaper.subjectId,
          subject: subjectName,
          subjectColor:
            sharedPaper.subjectRef?.color ??
            (subjectName ? subjectColorForName(subjectName) : null),
          ownerName: sharedPaper.teacher.name,
          origin: "shared",
          questionCount: sharedPaper.questions.length,
          totalScore:
            Math.round(sharedPaper.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
        });
      }
    }
  }

  const classes: WizardClassOption[] = classRows.map((ct) => ({
    id: ct.class.id,
    name: ct.class.name,
    studentCount: ct.class._count.enrollments,
  }));

  return (
    <NewExamWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      banks={banks}
      papers={papers}
      classes={classes}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
        isOwnDepartment: true,
      }))}
      initialPaperId={preselectId}
    />
  );
}
