// 跨多题库聚合去重维度与库存统计
import type { NextRequest } from "next/server";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { crossBankDimensionsSchema } from "@/lib/exam-compose";
import { getTeacherContext } from "@/lib/teacher-access";
import {
  aggregateDeduplicatedDimensions,
  loadReadableBanksQuestions,
} from "@/lib/compose-server";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = crossBankDimensionsSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const loaded = await loadReadableBanksQuestions(teacher, parsed.data.bankIds);
  if (!loaded.ok) return fail(loaded.code, loaded.message);

  const dims = aggregateDeduplicatedDimensions(
    loaded.questions,
    parsed.data.bankIds,
    loaded.unitOrderMap,
  );
  return ok({
    banks: loaded.banks,
    ...dims,
  });
}
