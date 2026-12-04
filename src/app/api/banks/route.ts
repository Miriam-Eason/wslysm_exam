// 题库列表（我的 + 已收藏 + 共享）与新建题库（默认私有）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { createBankSchema } from "@/lib/validations/bank";
import { getTeacherContext, resolveOrCreateSubject } from "@/lib/teacher-access";
import { loadTeacherBanksData } from "@/lib/teacher-resources";

export async function GET() {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const data = await loadTeacherBanksData(teacher);
  return ok(data);
}

export async function POST(req: NextRequest) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const body = await req.json().catch(() => null);
  const parsed = createBankSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  let resolvedSubject = { subjectId: null as number | null, subjectName: null as string | null };
  try {
    resolvedSubject = await resolveOrCreateSubject(
      teacher.departmentId,
      teacher.id,
      parsed.data.subjectId,
      parsed.data.subject,
    );
  } catch (e) {
    if (e instanceof Error && e.message === "SUBJECT_NOT_FOUND") {
      return fail("NOT_FOUND", "所选科目不存在");
    }
    if (e instanceof Error && e.message === "SUBJECT_WRONG_DEPARTMENT") {
      return fail("FORBIDDEN", "不能使用其他系部的科目");
    }
    throw e;
  }

  const created = await prisma.questionBank.create({
    data: {
      name: parsed.data.name,
      description: parsed.data.description || null,
      subject: resolvedSubject.subjectName,
      subjectId: resolvedSubject.subjectId,
      departmentId: teacher.departmentId,
      allowSelfPractice: parsed.data.allowSelfPractice,
      createdBy: teacher.id,
    },
  });

  return ok(
    {
      id: created.id,
      name: created.name,
      subjectId: created.subjectId,
      subject: created.subject,
      allowSelfPractice: created.allowSelfPractice,
    },
    { status: 201 },
  );
}
