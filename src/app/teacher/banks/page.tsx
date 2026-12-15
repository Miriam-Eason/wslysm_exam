import { requireRole } from "@/lib/auth-guard";
import { getTeacherShellMeta } from "@/lib/teacher-access";
import { loadTeacherBanksData } from "@/lib/teacher-resources";
import { BanksWorkspace } from "@/components/teacher/banks/banks-workspace";
import type { BankSummary } from "@/components/teacher/banks/types";

export const metadata = {
  title: "题库管理 · 无锡旅游商贸助学宝",
};

export default async function TeacherBanksPage() {
  const session = await requireRole("teacher");
  const teacher = await getTeacherShellMeta(Number(session.user.id));
  if (!teacher) return null;

  const data = await loadTeacherBanksData(teacher);
  const serialize = (b: (typeof data.ownBanks)[number]): BankSummary => ({
    ...b,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  });

  return (
    <BanksWorkspace
      userName={teacher.name}
      userUsername={teacher.username}
      userDepartmentName={teacher.departmentName}
      isAdmin={teacher.isAdmin}
      initialData={{
        ownBanks: data.ownBanks.map(serialize),
        savedBanks: data.savedBanks.map(serialize),
        sharedBanks: data.sharedBanks.map(serialize),
        subjects: data.subjects,
        formSubjects: data.formSubjects,
      }}
    />
  );
}
