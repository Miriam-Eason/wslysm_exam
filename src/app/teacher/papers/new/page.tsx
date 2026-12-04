import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getTeacherShellMeta, subjectColorForName } from "@/lib/teacher-access";
import { loadComposerBanks } from "@/lib/teacher-resources";
import { NewPaperWorkspace } from "@/components/teacher/papers/new-paper-workspace";

export const metadata = {
  title: "新建标准试卷 · 无锡旅游商贸助学宝",
};

export default async function TeacherNewPaperPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) return null;

  const [banks, subjects] = await Promise.all([
    loadComposerBanks(teacher),
    teacher.departmentId
      ? prisma.subject.findMany({
          where: { departmentId: teacher.departmentId },
          orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          select: { id: true, name: true, color: true },
        })
      : Promise.resolve([]),
  ]);

  return (
    <NewPaperWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      banks={banks}
      subjects={subjects.map((s) => ({
        id: s.id,
        name: s.name,
        color: s.color ?? subjectColorForName(s.name),
        isOwnDepartment: true,
      }))}
    />
  );
}
