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

  // 清理这些教师对“非目标系部”资源的收藏引用
  if (departmentId === null) {
    await tx.teacherSavedBank.deleteMany({
      where: { teacherId: { in: teacherIds } },
    });
    await tx.teacherSavedPaper.deleteMany({
      where: { teacherId: { in: teacherIds } },
    });
  } else {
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

    // 清理非目标系部教师对这些随迁题库/试卷的收藏
    if (bankIds.length > 0) {
      await tx.teacherSavedBank.deleteMany({
        where: {
          bankId: { in: bankIds },
          ...(departmentId === null
            ? {}
            : { teacher: { OR: [{ departmentId: null }, { departmentId: { not: departmentId } }] } }),
        },
      });
    }
    if (paperIds.length > 0) {
      await tx.teacherSavedPaper.deleteMany({
        where: {
          paperId: { in: paperIds },
          ...(departmentId === null
            ? {}
            : { teacher: { OR: [{ departmentId: null }, { departmentId: { not: departmentId } }] } }),
        },
      });
    }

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
