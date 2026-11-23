import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { NewPaperClient } from "@/components/teacher/papers/new-paper-client";

export const metadata = { title: "新建标准试卷 · 无锡旅游商贸助考宝" };

export default async function NewPaperPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [ownBanks, savedRows, subjects] = await Promise.all([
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
      orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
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
    ...savedRows.map((s) => ({
      id: s.bank.id,
      name: s.bank.name,
      subjectId: s.bank.subjectId,
      subject: s.bank.subjectRef?.name ?? s.bank.subject ?? null,
      ownerName: s.bank.teacher.name,
      origin: "saved" as const,
      questionCount: s.bank._count.questions,
    })),
  ];

  return (
    <NewPaperClient
      banks={banks}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
      }))}
    />
  );
}
