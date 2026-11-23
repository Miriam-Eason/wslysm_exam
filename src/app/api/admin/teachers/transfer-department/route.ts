// 超管：批量划转教师所属系部（可选同步迁移名下题库、试卷与科目重绑）
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { ok, fail } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { transferDepartmentSchema } from "@/lib/validations/teacher";
import { normalizeSubjectName, subjectColorForName } from "@/lib/teacher-access";

export async function POST(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const body = await req.json().catch(() => null);
  const parsed = transferDepartmentSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "参数校验失败", parsed.error.flatten());

  const { departmentId, migrateResources } = parsed.data;
  const teacherIds = [...new Set(parsed.data.teacherIds)];

  const targetDept = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!targetDept) return fail("NOT_FOUND", "目标系部不存在");

  const teachers = await prisma.teacher.findMany({
    where: { id: { in: teacherIds } },
    select: { id: true, departmentId: true },
  });
  if (teachers.length !== teacherIds.length) {
    return fail("NOT_FOUND", "部分教师账号不存在");
  }

  const result = await prisma.$transaction(async (tx) => {
    const teacherRes = await tx.teacher.updateMany({
      where: { id: { in: teacherIds } },
      data: { departmentId },
    });

    // 清理这些教师对“非目标系部”资源的收藏引用
    await tx.teacherSavedBank.deleteMany({
      where: {
        teacherId: { in: teacherIds },
        bank: {
          OR: [{ departmentId: null }, { departmentId: { not: departmentId } }],
        },
      },
    });
    await tx.teacherSavedPaper.deleteMany({
      where: {
        teacherId: { in: teacherIds },
        paper: {
          OR: [{ departmentId: null }, { departmentId: { not: departmentId } }],
        },
      },
    });

    let migratedBanks = 0;
    let migratedPapers = 0;

    if (migrateResources) {
      const targetSubjects = await tx.subject.findMany({
        where: { departmentId },
        select: { id: true, name: true },
      });
      const targetSubjectMap = new Map(targetSubjects.map((s) => [s.name, s.id]));

      async function ensureTargetSubject(nameRaw: string | null, colorHint?: string | null): Promise<number | null> {
        const name = normalizeSubjectName(nameRaw);
        if (!name) return null;
        const existingId = targetSubjectMap.get(name);
        if (existingId) return existingId;
        const created = await tx.subject.upsert({
          where: { departmentId_name: { departmentId, name } },
          update: {},
          create: {
            departmentId,
            name,
            color: colorHint ?? subjectColorForName(name),
            createdBy: g.userId,
          },
          select: { id: true },
        });
        targetSubjectMap.set(name, created.id);
        return created.id;
      }

      const [banks, papers, exams] = await Promise.all([
        tx.questionBank.findMany({
          where: { createdBy: { in: teacherIds } },
          include: { subjectRef: { select: { name: true, color: true } } },
        }),
        tx.paper.findMany({
          where: { createdBy: { in: teacherIds } },
          include: { subjectRef: { select: { name: true, color: true } } },
        }),
        tx.exam.findMany({
          where: { createdBy: { in: teacherIds }, subjectId: { not: null } },
          include: { subjectRef: { select: { name: true, color: true } } },
        }),
      ]);

      const bankIds = banks.map((b) => b.id);
      const paperIds = papers.map((p) => p.id);

      // 清理非目标系部教师对这些随迁题库/试卷的收藏
      if (bankIds.length > 0) {
        await tx.teacherSavedBank.deleteMany({
          where: {
            bankId: { in: bankIds },
            teacher: { OR: [{ departmentId: null }, { departmentId: { not: departmentId } }] },
          },
        });
      }
      if (paperIds.length > 0) {
        await tx.teacherSavedPaper.deleteMany({
          where: {
            paperId: { in: paperIds },
            teacher: { OR: [{ departmentId: null }, { departmentId: { not: departmentId } }] },
          },
        });
      }

      for (const b of banks) {
        const nextSubjectId = await ensureTargetSubject(
          b.subjectRef?.name ?? b.subject,
          b.subjectRef?.color,
        );
        await tx.questionBank.update({
          where: { id: b.id },
          data: {
            departmentId,
            subjectId: nextSubjectId,
            ...(b.subjectRef?.name ? { subject: b.subjectRef.name } : {}),
          },
        });
        migratedBanks += 1;
      }

      for (const p of papers) {
        const nextSubjectId = await ensureTargetSubject(
          p.subjectRef?.name ?? null,
          p.subjectRef?.color,
        );
        await tx.paper.update({
          where: { id: p.id },
          data: { departmentId, subjectId: nextSubjectId },
        });
        migratedPapers += 1;
      }

      for (const ex of exams) {
        const nextSubjectId = await ensureTargetSubject(
          ex.subjectRef?.name ?? null,
          ex.subjectRef?.color,
        );
        if (nextSubjectId !== ex.subjectId) {
          await tx.exam.update({
            where: { id: ex.id },
            data: { subjectId: nextSubjectId },
          });
        }
      }
    }

    return {
      updatedTeachers: teacherRes.count,
      departmentId,
      departmentName: targetDept.name,
      migratedBanks,
      migratedPapers,
    };
  });

  return ok(result);
}
