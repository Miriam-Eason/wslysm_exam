import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { canReadPaper, getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { NewExamWorkspace } from "@/components/ui-demo/exams/new-exam-workspace";
import type {
  WizardClassOption,
  WizardPaperOption,
} from "@/components/ui-demo/exams/types";
import type { ComposerBankOption } from "@/components/ui-demo/shared/types";

export const metadata = {
  title: "新建考试（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoNewExamPage({
  searchParams,
}: {
  searchParams: Promise<{ paperId?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const sp = await searchParams;
  const rawPaperId = sp.paperId ? Number(sp.paperId) : null;
  const preselectId =
    rawPaperId && Number.isInteger(rawPaperId) && rawPaperId > 0 ? rawPaperId : null;

  const [ownBanks, savedBankRows, ownPapers, savedPaperRows, classRows, subjects, teacherMeta] =
    await Promise.all([
      prisma.questionBank.findMany({
        where: { createdBy: teacher.id },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
        include: {
          subjectRef: { select: { name: true, color: true } },
          teacher: { select: { name: true } },
          _count: { select: { questions: true } },
        },
      }),
      prisma.teacherSavedBank.findMany({
        where: {
          teacherId: teacher.id,
          bank: {
            visibility: "DEPARTMENT",
            ...(teacher.departmentId ? { departmentId: teacher.departmentId } : {}),
            createdBy: { not: teacher.id },
          },
        },
        orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
        include: {
          bank: {
            include: {
              subjectRef: { select: { name: true, color: true } },
              teacher: { select: { name: true } },
              _count: { select: { questions: true } },
            },
          },
        },
      }),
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
          paper: {
            deletedAt: null,
            visibility: "DEPARTMENT",
            ...(teacher.departmentId ? { departmentId: teacher.departmentId } : {}),
            createdBy: { not: teacher.id },
          },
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
      prisma.teacher.findUnique({
        where: { id: teacher.id },
        select: { name: true, username: true, isAdmin: true },
      }),
    ]);

  const banks: ComposerBankOption[] = [
    ...ownBanks.map((b) => {
      const subjectName = b.subjectRef?.name ?? b.subject ?? null;
      return {
        id: b.id,
        name: b.name,
        subjectId: b.subjectId,
        subject: subjectName,
        subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        ownerName: b.teacher.name,
        origin: "own" as const,
        questionCount: b._count.questions,
      };
    }),
    ...savedBankRows.map((s) => {
      const b = s.bank;
      const subjectName = b.subjectRef?.name ?? b.subject ?? null;
      return {
        id: b.id,
        name: b.name,
        subjectId: b.subjectId,
        subject: subjectName,
        subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        ownerName: b.teacher.name,
        origin: "saved" as const,
        questionCount: b._count.questions,
      };
    }),
  ];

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

  // 若通过分享试卷详情直接点「发布考试」，即便尚未收藏，只要同系部只读可见也纳入预选列表
  if (preselectId && !papers.some((p) => p.id === preselectId)) {
    const sharedPaper = await prisma.paper.findUnique({
      where: { id: preselectId },
      include: {
        subjectRef: { select: { name: true, color: true } },
        teacher: { select: { name: true } },
        questions: { select: { score: true } },
      },
    });
    if (sharedPaper && !sharedPaper.deletedAt && canReadPaper(teacher, sharedPaper)) {
      const subjectName = sharedPaper.subjectRef?.name ?? null;
      papers.unshift({
        id: sharedPaper.id,
        name: sharedPaper.name,
        subjectId: sharedPaper.subjectId,
        subject: subjectName,
        subjectColor:
          sharedPaper.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
        ownerName: sharedPaper.teacher.name,
        origin: "shared",
        questionCount: sharedPaper.questions.length,
        totalScore:
          Math.round(sharedPaper.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
      });
    }
  }

  const classes: WizardClassOption[] = classRows.map((ct) => ({
    id: ct.class.id,
    name: ct.class.name,
    studentCount: ct.class._count.enrollments,
  }));

  return (
    <NewExamWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={Boolean(teacherMeta?.isAdmin)}
      banks={banks}
      papers={papers}
      classes={classes}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
      }))}
      initialPaperId={preselectId}
    />
  );
}
