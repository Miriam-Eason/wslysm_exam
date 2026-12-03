// 教师所属系部变更与资源随迁统一事务服务（服务端专用）
import type { Prisma } from "@prisma/client";
import { syncBankQuestionsChaptersToSubject } from "@/lib/course-chapters";
import { normalizeSubjectName, subjectColorForName } from "@/lib/teacher-access";

export type TransferTeachersDepartmentParams = {
  teacherIds: number[];
  departmentId: number | null;
  migrateResources: boolean;
  operatorId: number;
};

export type TransferTeachersDepartmentResult = {
  updatedTeachers: number;
  departmentId: number | null;
  migratedBanks: number;
  migratedPapers: number;
  updatedExams: number;
};

export async function transferTeachersDepartment(
  tx: Prisma.TransactionClient,
  params: TransferTeachersDepartmentParams,
): Promise<TransferTeachersDepartmentResult> {
  const teacherIds = [...new Set(params.teacherIds)];
  const { departmentId, migrateResources, operatorId } = params;

  const teacherRes = await tx.teacher.updateMany({
    where: { id: { in: teacherIds } },
    data: { departmentId },
  });

  // 清理这些教师在目标系部下不再具备读权限的收藏引用（保留个人协作成员身份对应的收藏）
  const [savedBanks, savedPapers] = await Promise.all([
    tx.teacherSavedBank.findMany({
      where: { teacherId: { in: teacherIds } },
      select: {
        teacherId: true,
        bankId: true,
        bank: {
          select: {
            createdBy: true,
            members: {
              where: { teacherId: { in: teacherIds } },
              select: { teacherId: true },
            },
            departmentShares:
              departmentId !== null
                ? { where: { departmentId }, select: { departmentId: true } }
                : false,
          },
        },
      },
    }),
    tx.teacherSavedPaper.findMany({
      where: { teacherId: { in: teacherIds } },
      select: {
        teacherId: true,
        paperId: true,
        paper: {
          select: {
            createdBy: true,
            deletedAt: true,
            members: {
              where: { teacherId: { in: teacherIds } },
              select: { teacherId: true },
            },
            departmentShares:
              departmentId !== null
                ? { where: { departmentId }, select: { departmentId: true } }
                : false,
          },
        },
      },
    }),
  ]);

  for (const row of savedBanks) {
    const hasMember = row.bank.members.some((m) => m.teacherId === row.teacherId);
    const hasDept =
      departmentId !== null &&
      Array.isArray(row.bank.departmentShares) &&
      row.bank.departmentShares.length > 0;
    if (!hasMember && !hasDept && row.bank.createdBy !== row.teacherId) {
      await tx.teacherSavedBank.delete({
        where: { teacherId_bankId: { teacherId: row.teacherId, bankId: row.bankId } },
      });
    }
  }

  for (const row of savedPapers) {
    const hasMember = row.paper.members.some((m) => m.teacherId === row.teacherId);
    const hasDept =
      departmentId !== null &&
      Array.isArray(row.paper.departmentShares) &&
      row.paper.departmentShares.length > 0;
    if (
      row.paper.deletedAt !== null ||
      (!hasMember && !hasDept && row.paper.createdBy !== row.teacherId)
    ) {
      await tx.teacherSavedPaper.delete({
        where: { teacherId_paperId: { teacherId: row.teacherId, paperId: row.paperId } },
      });
    }
  }

  let migratedBanks = 0;
  let migratedPapers = 0;
  let updatedExams = 0;

  if (migrateResources) {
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

    if (departmentId === null) {
      if (bankIds.length > 0) {
        const bankRes = await tx.questionBank.updateMany({
          where: { id: { in: bankIds } },
          data: { departmentId: null },
        });
        migratedBanks = bankRes.count;
      }
      if (paperIds.length > 0) {
        const paperRes = await tx.paper.updateMany({
          where: { id: { in: paperIds } },
          data: { departmentId: null },
        });
        migratedPapers = paperRes.count;
      }
    } else {
      const targetSubjects = await tx.subject.findMany({
        where: { departmentId },
        select: { id: true, name: true },
      });
      const targetSubjectMap = new Map(targetSubjects.map((s) => [s.name, s.id]));

      async function ensureTargetSubject(
        nameRaw: string | null,
        colorHint?: string | null,
      ): Promise<number | null> {
        const name = normalizeSubjectName(nameRaw);
        if (!name) return null;
        const existingId = targetSubjectMap.get(name);
        if (existingId) return existingId;
        const created = await tx.subject.upsert({
          where: { departmentId_name: { departmentId: departmentId!, name } },
          update: {},
          create: {
            departmentId: departmentId!,
            name,
            color: colorHint ?? subjectColorForName(name),
            createdBy: operatorId,
          },
          select: { id: true },
        });
        targetSubjectMap.set(name, created.id);
        return created.id;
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
        if (nextSubjectId !== b.subjectId) {
          await Promise.all([
            tx.studentQuestionProgress.updateMany({
              where: { question: { bankId: b.id } },
              data: { subjectId: nextSubjectId },
            }),
            tx.selfPracticeLog.updateMany({
              where: { bankId: b.id },
              data: { subjectId: nextSubjectId },
            }),
            syncBankQuestionsChaptersToSubject(tx, {
              bankId: b.id,
              targetSubjectId: nextSubjectId,
              operatorId,
            }),
          ]);
        }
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
          updatedExams += 1;
        }
      }
    }
  }

  return {
    updatedTeachers: teacherRes.count,
    departmentId,
    migratedBanks,
    migratedPapers,
    updatedExams,
  };
}
