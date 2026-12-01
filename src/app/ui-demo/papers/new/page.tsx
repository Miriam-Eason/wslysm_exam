import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { NewPaperWorkspace } from "@/components/ui-demo/papers/new-paper-workspace";

export const metadata = {
  title: "新建标准试卷（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoNewPaperPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [ownBanks, savedRows, subjects, teacherMeta] = await Promise.all([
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

  const banks = [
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
    ...savedRows.map((s) => {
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

  return (
    <NewPaperWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={Boolean(teacherMeta?.isAdmin)}
      banks={banks}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
      }))}
    />
  );
}
