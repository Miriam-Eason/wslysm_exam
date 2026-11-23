import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { canReadPaper, getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { CreateExamWizard, type WizardPaperOption } from "@/components/teacher/exams/create-exam-wizard";

export const metadata = { title: "新建考试 · 无锡旅游商贸助考宝" };

export default async function NewExamPage({
  searchParams,
}: {
  searchParams: Promise<{ paperId?: string }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const sp = await searchParams;
  const preselectId = sp.paperId ? Number(sp.paperId) : null;

  const [ownBanks, savedBankRows, ownPapers, savedPaperRows, classRows, subjects] =
    await Promise.all([
      prisma.questionBank.findMany({
        where: { createdBy: teacher.id },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
        include: {
          subjectRef: { select: { name: true } },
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
        include: {
          bank: {
            include: {
              subjectRef: { select: { name: true } },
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
          subjectRef: { select: { name: true } },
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
        include: {
          paper: {
            include: {
              subjectRef: { select: { name: true } },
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

  const banks = [
    ...ownBanks.map((b) => ({
      id: b.id,
      name: b.name,
      subjectId: b.subjectId,
      subject: b.subjectRef?.name ?? b.subject ?? null,
      ownerName: b.teacher.name,
      origin: "own" as const,
      questionCount: b._count.questions,
    })),
    ...savedBankRows.map((s) => ({
      id: s.bank.id,
      name: s.bank.name,
      subjectId: s.bank.subjectId,
      subject: s.bank.subjectRef?.name ?? s.bank.subject ?? null,
      ownerName: s.bank.teacher.name,
      origin: "saved" as const,
      questionCount: s.bank._count.questions,
    })),
  ];

  const papers: WizardPaperOption[] = [
    ...ownPapers.map((p) => ({
      id: p.id,
      name: p.name,
      subjectId: p.subjectId,
      subject: p.subjectRef?.name ?? null,
      ownerName: p.teacher.name,
      origin: "own" as const,
      questionCount: p.questions.length,
      totalScore: Math.round(p.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
    })),
    ...savedPaperRows.map((s) => ({
      id: s.paper.id,
      name: s.paper.name,
      subjectId: s.paper.subjectId,
      subject: s.paper.subjectRef?.name ?? null,
      ownerName: s.paper.teacher.name,
      origin: "saved" as const,
      questionCount: s.paper.questions.length,
      totalScore: Math.round(s.paper.questions.reduce((st, q) => st + q.score, 0) * 100) / 100,
    })),
  ];

  // 若通过分享试卷详情直接点「发布考试」，即便尚未收藏，只要同系部只读可见也纳入预选列表
  if (preselectId && !papers.some((p) => p.id === preselectId)) {
    const sharedPaper = await prisma.paper.findUnique({
      where: { id: preselectId },
      include: {
        subjectRef: { select: { name: true } },
        teacher: { select: { name: true } },
        questions: { select: { score: true } },
      },
    });
    if (sharedPaper && canReadPaper(teacher, sharedPaper)) {
      papers.unshift({
        id: sharedPaper.id,
        name: sharedPaper.name,
        subjectId: sharedPaper.subjectId,
        subject: sharedPaper.subjectRef?.name ?? null,
        ownerName: sharedPaper.teacher.name,
        origin: "shared",
        questionCount: sharedPaper.questions.length,
        totalScore:
          Math.round(sharedPaper.questions.reduce((s, q) => s + q.score, 0) * 100) / 100,
      });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">新建考试 / 练习</h1>
        <p className="text-sm text-on-surface-variant">
          支持选用标准试卷或跨题库抽题，提交后立即生成不可变试卷快照。
        </p>
      </header>
      <CreateExamWizard
        banks={banks}
        papers={papers}
        classes={classRows.map((ct) => ({
          id: ct.class.id,
          name: ct.class.name,
          studentCount: ct.class._count.enrollments,
        }))}
        subjects={subjects.map((s) => ({
          id: s.id,
          name: s.name,
          color: s.color ?? subjectColorForName(s.name),
        }))}
        initialPaperId={preselectId}
      />
    </div>
  );
}
