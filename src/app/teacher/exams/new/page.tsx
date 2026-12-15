import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import {
  buildSharedPaperWhere,
  canReadRole,
  getPaperAccessRole,
  getTeacherShellMeta,
  subjectColorForName,
  type AccessibleSubjectInput,
} from "@/lib/teacher-access";
import { loadComposerBanks, loadTeacherActiveSubjects } from "@/lib/teacher-resources";
import { NewExamWorkspace } from "@/components/teacher/exams/new-exam-workspace";
import type {
  WizardClassOption,
  WizardPaperOption,
} from "@/components/teacher/exams/types";

export const metadata = {
  title: "新建考试 · 无锡旅游商贸助学宝",
};

const wizardPaperSubjectSelect = {
  id: true,
  name: true,
  color: true,
  departmentId: true,
  sortOrder: true,
  department: { select: { name: true } },
} as const;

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

  const [banks, ownPapers, savedPaperRows, classRows] = await Promise.all([
    loadComposerBanks(teacher),
    prisma.paper.findMany({
      where: { createdBy: teacher.id, deletedAt: null },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: wizardPaperSubjectSelect },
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
            subjectRef: { select: wizardPaperSubjectSelect },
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
        subjectDepartmentName: p.subjectRef?.department?.name ?? null,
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
        subjectDepartmentName: p.subjectRef?.department?.name ?? null,
        ownerName: p.teacher.name,
        origin: "saved" as const,
        questionCount: p.questions.length,
        totalScore: Math.round(p.questions.reduce((st, q) => st + q.score, 0) * 100) / 100,
      };
    }),
  ];

  const extraSubjects: AccessibleSubjectInput[] = [];

  // 若通过分享试卷详情直接点「发布考试」，即便尚未收藏，只要有读权限也纳入预选列表与在用科目
  if (preselectId && !papers.some((p) => p.id === preselectId)) {
    const paperAccess = await getPaperAccessRole(prisma, teacher, preselectId);
    if (paperAccess && canReadRole(paperAccess.role)) {
      const sharedPaper = await prisma.paper.findUnique({
        where: { id: preselectId },
        include: {
          subjectRef: { select: wizardPaperSubjectSelect },
          teacher: { select: { name: true } },
          questions: { select: { score: true } },
        },
      });
      if (sharedPaper && !sharedPaper.deletedAt) {
        const subjectName = sharedPaper.subjectRef?.name ?? null;
        if (sharedPaper.subjectRef) {
          extraSubjects.push({
            id: sharedPaper.subjectRef.id,
            name: sharedPaper.subjectRef.name,
            color: sharedPaper.subjectRef.color,
            departmentId: sharedPaper.subjectRef.departmentId,
            departmentName: sharedPaper.subjectRef.department.name,
            sortOrder: sharedPaper.subjectRef.sortOrder,
          });
        }
        papers.unshift({
          id: sharedPaper.id,
          name: sharedPaper.name,
          subjectId: sharedPaper.subjectId,
          subject: subjectName,
          subjectColor:
            sharedPaper.subjectRef?.color ??
            (subjectName ? subjectColorForName(subjectName) : null),
          subjectDepartmentName: sharedPaper.subjectRef?.department?.name ?? null,
          ownerName: sharedPaper.teacher.name,
          origin: "shared",
          questionCount: sharedPaper.questions.length,
          totalScore:
            Math.round(sharedPaper.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
        });
      }
    }
  }

  const subjects = await loadTeacherActiveSubjects(teacher, {
    ownDepartmentOnly: false,
    extraSubjects,
  });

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
      subjects={subjects}
      initialPaperId={preselectId}
    />
  );
}
