import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { PapersDemoWorkspace } from "@/components/ui-demo/papers/papers-demo-workspace";
import type { PaperSummary } from "@/components/ui-demo/papers/types";

export const metadata = {
  title: "试卷管理（UI Demo） · 无锡旅游商贸助考宝",
};

export default async function UiDemoPapersPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) return null;

  const [ownRows, savedRows, sharedRows, subjects, teacherMeta] = await Promise.all([
    prisma.paper.findMany({
      where: { createdBy: teacher.id, deletedAt: null },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
      include: {
        subjectRef: { select: { id: true, name: true, color: true } },
        teacher: { select: { name: true } },
        questions: { select: { score: true } },
        _count: { select: { exams: true } },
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
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            questions: { select: { score: true } },
            _count: { select: { exams: true } },
          },
        },
      },
    }),
    teacher.departmentId
      ? prisma.paper.findMany({
          where: {
            deletedAt: null,
            departmentId: teacher.departmentId,
            visibility: "DEPARTMENT",
            createdBy: { not: teacher.id },
          },
          orderBy: { updatedAt: "desc" },
          include: {
            subjectRef: { select: { id: true, name: true, color: true } },
            teacher: { select: { name: true } },
            questions: { select: { score: true } },
            _count: { select: { exams: true } },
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

  const savedSet = new Set(savedRows.map((s) => s.paperId));

  const format = (
    p: (typeof ownRows)[number],
    origin: "own" | "saved" | "shared",
    isPinned: boolean,
  ): PaperSummary => {
    const totalScore = Math.round(p.questions.reduce((s, q) => s + q.score, 0) * 100) / 100;
    const subjectName = p.subjectRef?.name ?? null;
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      subjectId: p.subjectId,
      subject: subjectName,
      subjectColor: p.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null),
      visibility: p.visibility,
      isPinned,
      isSaved: origin === "saved" || savedSet.has(p.id),
      origin,
      ownerId: p.createdBy,
      ownerName: p.teacher.name,
      copiedFromTeacherName: p.copiedFromTeacherName,
      questionCount: p.questions.length,
      totalScore,
      publishedCount: p._count.exams,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  };

  return (
    <PapersDemoWorkspace
      userName={teacherMeta?.name ?? session.user.name ?? "教师"}
      userUsername={teacherMeta?.username ?? "teacher"}
      isAdmin={Boolean(teacherMeta?.isAdmin)}
      initialData={{
        ownPapers: ownRows.map((p) => format(p, "own", p.isPinned)),
        savedPapers: savedRows.map((s) => format(s.paper, "saved", s.isPinned)),
        sharedPapers: sharedRows.map((p) => format(p, "shared", false)),
        subjects: subjects.map((s) => ({
          id: s.id,
          name: s.name,
          color: s.color ?? subjectColorForName(s.name),
        })),
      }}
    />
  );
}
