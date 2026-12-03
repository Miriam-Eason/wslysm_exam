// 题库维度统计（S14 灵活组卷）：按 单元/知识点/题型/难度 分组出库存，喂配额表 & 明细下拉。
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { compareUnitValues, normalizeChapterName } from "@/lib/course-chapters";
import { canReadRole, getBankAccessRole, getTeacherContext } from "@/lib/teacher-access";

type Bucket = { value: string; count: number };

// 归一化（trim，null→""=未标注）后按值合并计数，空桶排到最后
function mergeBuckets(
  rows: { value: string | null; count: number }[],
  unitOrderMap?: Map<string, number>,
): Bucket[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = (r.value ?? "").trim();
    map.set(key, (map.get(key) ?? 0) + r.count);
  }
  return [...map.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => {
      if (unitOrderMap) {
        const ka = normalizeChapterName(a.value) ?? "";
        const kb = normalizeChapterName(b.value) ?? "";
        return compareUnitValues(ka, kb, unitOrderMap);
      }
      if (a.value === "" && b.value !== "") return 1;
      if (b.value === "" && a.value !== "") return -1;
      return a.value.localeCompare(b.value, "zh-CN");
    });
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const { id } = await params;
  const bankId = Number(id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权查看该题库");
  const bank = access.bank;

  const [byUnit, byKp, byType, byDiff, total, subjectChapters] = await Promise.all([
    prisma.question.groupBy({ by: ["unit"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["knowledgePoint"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["type"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["difficulty"], where: { bankId }, _count: { _all: true } }),
    prisma.question.count({ where: { bankId } }),
    bank.subjectId !== null
      ? prisma.courseChapter.findMany({
          where: { subjectId: bank.subjectId },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { name: true },
        })
      : Promise.resolve([]),
  ]);

  const chapterOrderMap = new Map<string, number>();
  subjectChapters.forEach((ch, idx) => {
    chapterOrderMap.set(ch.name, idx);
  });

  return ok({
    bank: { id: bank.id, name: bank.name },
    total,
    units: mergeBuckets(
      byUnit.map((r) => ({ value: r.unit, count: r._count._all })),
      chapterOrderMap,
    ),
    knowledgePoints: mergeBuckets(byKp.map((r) => ({ value: r.knowledgePoint, count: r._count._all }))),
    types: byType.map((r) => ({ value: r.type, count: r._count._all })),
    difficulties: byDiff.map((r) => ({ value: r.difficulty, count: r._count._all })),
  });
}
