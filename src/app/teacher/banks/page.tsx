import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { BanksWorkspace } from "@/components/teacher/banks/banks-workspace";
import type { BankSummary } from "@/components/teacher/banks/types";

export const metadata = {
  title: "题库管理 · 无锡旅游商贸助学宝",
};

export default async function TeacherBanksPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [ownRows, savedRows, sharedRows, subjects, teacherMeta] = await Promise.all([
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
    prisma.teacher.findUnique({
      where: { id: teacher.id },
      select: { name: true, username: true, isAdmin: true },
    }),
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
    <BanksWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={Boolean(teacherMeta?.isAdmin)}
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
  );
}
