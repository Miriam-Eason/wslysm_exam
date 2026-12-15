import { requireRole } from "@/lib/auth-guard";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import { loadComposerBanks, loadTeacherActiveSubjects } from "@/lib/teacher-resources";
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
    loadTeacherActiveSubjects(teacher, { ownDepartmentOnly: false }),
  ]);

  return (
    <NewPaperWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      banks={banks}
      subjects={subjects}
    />
  );
}
