import { requireRole } from "@/lib/auth-guard";
import { StudentHomeClient } from "@/components/student/student-home-client";

export default async function StudentHome() {
  const session = await requireRole("student");
  return <StudentHomeClient studentName={session.user.name ?? "同学"} />;
}
