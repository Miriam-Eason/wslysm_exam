import { requireRole } from "@/lib/auth-guard";
import { SubjectDetailClient } from "@/components/student/subject-detail-client";

export default async function StudentSubjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ subjectId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireRole("student");
  const { subjectId } = await params;
  const { tab } = await searchParams;

  return (
    <SubjectDetailClient
      subjectKey={decodeURIComponent(subjectId)}
      initialTab={tab === "practice" ? "practice" : "tasks"}
    />
  );
}
