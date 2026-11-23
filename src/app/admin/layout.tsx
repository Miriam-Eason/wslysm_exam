import { requireRole } from "@/lib/auth-guard";
import { AdminSidebar } from "@/components/admin/sidebar";

// 超管端统一框架：左侧 Sidebar（240px）+ 右侧内容区（max-w 1200）；服务端二次鉴权。
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("admin");

  return (
    <div className="flex min-h-screen flex-col bg-surface min-[861px]:flex-row">
      <AdminSidebar userName={session.user.name ?? "超管"} />
      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-[1280px] px-4 py-5 min-[861px]:px-8 min-[861px]:py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
