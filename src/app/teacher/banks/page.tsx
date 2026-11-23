import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { BankList, type BankSummary } from "@/components/teacher/banks/bank-list";

export const metadata = { title: "题库管理 · 无锡旅游商贸助考宝" };

export default async function BanksPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [ownRows, savedRows, sharedRows, subjects] = await Promise.all([
    prisma.questionBank.findMany({
      where: { createdBy: teacher.id },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: { id: true, name: true, color: true } },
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
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            _count: { select: { questions: true } },
          },
        },
      },
    }),
    teacher.departmentId
      ? prisma.questionBank.findMany({
          where: {
            departmentId: teacher.departmentId,
            visibility: "DEPARTMENT",
            createdBy: { not: teacher.id },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            _count: { select: { questions: true } },
          },
        })
      : Promise.resolve([]),
    teacher.departmentId
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve([]),
  ]);

  const savedIdSet = new Set(savedRows.map((s) => s.bankId));

  const format = (
    b: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ): BankSummary => {
    const subjectName = b.subjectRef?.name ?? b.subject ?? null;
    return {
      id: b.id,
      name: b.name,
      description: b.description,
      subjectId: b.subjectId,
      subject: subjectName,
      subjectColor: b.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      visibility: b.visibility,
      allowSelfPractice: b.allowSelfPractice,
      isPinned,
      isSaved: origin === "saved" || savedIdSet.has(b.id),
      origin,
      ownerId: b.createdBy,
      ownerName: b.teacher.name,
      copiedFromId: b.copiedFromId,
      copiedFromTeacherName: b.copiedFromTeacherName,
      questionCount: b._count.questions,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    };
  };

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">题库管理</h1>
        <p className="text-sm text-on-surface-variant">
          管理个人题库或收藏引用同系部共享题库；已组卷的试卷与考试快照不受删改影响。
        </p>
      </header>

      <BankList
        initialData={{
          ownBanks: ownRows.map((b) => format(b, "own", b.isPinned)),
          savedBanks: savedRows.map((s) => format(s.bank, "saved", s.isPinned)),
          sharedBanks: sharedRows.map((b) => format(b, "shared", false)),
          subjects: subjects.map((s) => ({
            id: s.id,
            name: s.name,
            color: s.color ?? subjectColorForName(s.name),
          })),
        }}
      />
    </div>
  );
}
