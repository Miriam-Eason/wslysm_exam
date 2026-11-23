import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { TeacherSidebar } from "@/components/teacher/sidebar";

// 教师端统一框架：桌面 240px 侧栏 + 移动端顶栏/抽屉；服务端二次鉴权。
export default async function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireRole("teacher");
  const teacher = await prisma.teacher.findUnique({
    where: { id: Number(session.user.id) },
    select: { isAdmin: true },
  });

  return (
    <div className="flex min-h-screen flex-col bg-surface min-[861px]:flex-row">
      <TeacherSidebar
        userName={session.user.name ?? "教师"}
        isAdmin={Boolean(teacher?.isAdmin)}
      />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1280px] px-4 py-5 min-[861px]:px-8 min-[861px]:py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
