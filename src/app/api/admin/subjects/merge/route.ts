// 超管：同系部内合并科目（将源科目的题库/试卷/考试/刷题进度事务迁移至目标主科目并删除源科目）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { mergeSubjectChaptersIntoTarget } from "@/lib/course-chapters";
import { mergeSubjectsSchema } from "@/lib/validations/subject";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const body = await req.json().catch(() => null);
  const parsed = mergeSubjectsSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const targetId = parsed.data.targetSubjectId;
  const sourceIds = [...new Set(parsed.data.sourceSubjectIds)].filter((id) => id !== targetId);
  if (sourceIds.length === 0) {
    return fail("VALIDATION", "待合并的源科目不能与目标科目相同");
  }

  const subjects = await prisma.subject.findMany({
    where: { id: { in: [targetId, ...sourceIds] } },
    select: { id: true, departmentId: true, name: true },
  });

  const target = subjects.find((s) => s.id === targetId);
  if (!target) return fail("NOT_FOUND", "目标主科目不存在");

  const sources = subjects.filter((s) => sourceIds.includes(s.id));
  if (sources.length !== sourceIds.length) {
    return fail("NOT_FOUND", "部分待合并科目不存在");
  }

  const wrongDept = sources.find((s) => s.departmentId !== target.departmentId);
  if (wrongDept) {
    return fail("VALIDATION", `仅允许合并同一系部内的科目（「${wrongDept.name}」不属于同一系部）`);
  }

  const result = await prisma.$transaction(async (tx) => {
    await mergeSubjectChaptersIntoTarget(tx, {
      sourceSubjectIds: sourceIds,
      targetSubjectId: target.id,
    });

    const [banks, papers, exams, progress] = await Promise.all([
      tx.questionBank.updateMany({
        where: { subjectId: { in: sourceIds } },
        data: { subjectId: target.id, subject: target.name },
      }),
      tx.paper.updateMany({
        where: { subjectId: { in: sourceIds } },
        data: { subjectId: target.id },
      }),
      tx.exam.updateMany({
        where: { subjectId: { in: sourceIds } },
        data: { subjectId: target.id },
      }),
      tx.studentQuestionProgress.updateMany({
        where: { subjectId: { in: sourceIds } },
        data: { subjectId: target.id },
      }),
      tx.selfPracticeLog.updateMany({
        where: { subjectId: { in: sourceIds } },
        data: { subjectId: target.id },
      }),
    ]);

    const deleted = await tx.subject.deleteMany({
      where: { id: { in: sourceIds } },
    });

    return {
      targetSubjectId: target.id,
      targetSubjectName: target.name,
      mergedCount: deleted.count,
      updatedBanks: banks.count,
      updatedPapers: papers.count,
      updatedExams: exams.count,
      updatedProgress: progress.count,
    };
  });

  return ok(result);
}
