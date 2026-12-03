import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { BrowseClient, type BrowseTab } from "@/components/admin/browse/browse-client";

export const metadata = { title: "数据浏览 · 无锡旅游商贸助学宝" };

const VALID_TABS: BrowseTab[] = ["classes", "banks", "papers", "exams"];

export default async function AdminBrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; table?: string }>;
}) {
  await requireRole("admin");

  const sp = await searchParams;
  const candidate = sp.tab ?? sp.table ?? "classes";
  const initialTab: BrowseTab = VALID_TABS.includes(candidate as BrowseTab)
    ? (candidate as BrowseTab)
    : "classes";

  const [departments, subjects] = await Promise.all([
    prisma.department.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
    prisma.subject.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, departmentId: true },
    }),
  ]);

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">全校数据浏览</h1>
        <p className="text-sm text-on-surface-variant">
          只读审计全校班级、题库、标准试卷及考试与练习数据，点击行可查看详情。
        </p>
      </header>

      <BrowseClient initialTab={initialTab} departments={departments} subjects={subjects} />
    </div>
  );
}
