import { requireRole } from "@/lib/auth-guard";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import { loadTeacherPapersData } from "@/lib/teacher-resources";
import { PapersWorkspace } from "@/components/teacher/papers/papers-workspace";
import type { PaperSummary } from "@/components/teacher/papers/types";

export const metadata = {
  title: "试卷管理 · 无锡旅游商贸助学宝",
};

export default async function TeacherPapersPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) return null;

  const data = await loadTeacherPapersData(teacher);
  const serialize = (p: (typeof data.ownPapers)[number]): PaperSummary => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  });

  return (
    <PapersWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      initialData={{
        ownPapers: data.ownPapers.map(serialize),
        savedPapers: data.savedPapers.map(serialize),
        sharedPapers: data.sharedPapers.map(serialize),
        subjects: data.subjects,
      }}
    />
  );
}
