// 考试/练习运行生命周期判断与服务端统一交卷判分事务逻辑
import { Prisma, type PrismaClient, type QuestionType } from "@prisma/client";
import { gradeQuestion } from "@/lib/grading";

/** 仅用于学生端到达截止时间自动交卷时的时钟偏移与错峰宽限（手动结束零宽限） */
export const DEADLINE_SUBMIT_GRACE_MS = 60_000;

export function isExamClosed(
  exam: { closedAt: Date | null; deadline: Date | null },
  now: Date = new Date(),
): boolean {
  if (exam.closedAt !== null) return true;
  if (exam.deadline !== null && exam.deadline.getTime() <= now.getTime()) return true;
  return false;
}

export function isExamClosedForSubmit(
  exam: { closedAt: Date | null; deadline: Date | null },
  now: Date = new Date(),
): boolean {
  if (exam.closedAt !== null) return true;
  if (
    exam.deadline !== null &&
    now.getTime() > exam.deadline.getTime() + DEADLINE_SUBMIT_GRACE_MS
  ) {
    return true;
  }
  return false;
}

export type ExamQuestionForGrading = {
  id: number;
  type: QuestionType;
  answer: unknown;
  score: number;
};

export async function gradeAndSubmitAttemptInTx(
  tx: Prisma.TransactionClient,
  params: {
    attemptId: number;
    studentId: number;
    examQuestions: ExamQuestionForGrading[];
    answersMap: Map<number, unknown>;
    elapsedSec: number;
    submittedAt: Date;
  },
): Promise<{
  submitted: boolean;
  totalScore: number;
  correctCount: number;
  totalCount: number;
}> {
  const graded: Array<{
    examQuestionId: number;
    chosen: unknown;
    isCorrect: boolean;
    scoreGot: number;
  }> = [];

  let totalScore = 0;
  let correctCount = 0;

  for (const eq of params.examQuestions) {
    const chosen = params.answersMap.get(eq.id) ?? null;
    const isCorrect = gradeQuestion(eq.type, eq.answer, chosen);
    const scoreGot = isCorrect ? eq.score : 0;
    totalScore += scoreGot;
    if (isCorrect) correctCount += 1;
    graded.push({
      examQuestionId: eq.id,
      chosen,
      isCorrect,
      scoreGot,
    });
  }

  // 原子抢占 IN_PROGRESS 状态，防止学生自主交卷与教师收卷并发重复写入
  const claimed = await tx.attempt.updateMany({
    where: { id: params.attemptId, status: "IN_PROGRESS" },
    data: {
      status: "SUBMITTED",
      score: totalScore,
      elapsedSec: params.elapsedSec,
      submittedAt: params.submittedAt,
      lastSavedAt: params.submittedAt,
    },
  });

  if (claimed.count === 0) {
    return {
      submitted: false,
      totalScore: 0,
      correctCount: 0,
      totalCount: graded.length,
    };
  }

  await tx.answerItem.deleteMany({ where: { attemptId: params.attemptId } });
  if (graded.length > 0) {
    await tx.answerItem.createMany({
      data: graded.map((g) => ({
        attemptId: params.attemptId,
        examQuestionId: g.examQuestionId,
        chosen: (g.chosen ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        isCorrect: g.isCorrect,
        scoreGot: g.scoreGot,
      })),
    });
  }

  const wrongQIds = graded
    .filter((g) => !g.isCorrect && g.chosen !== null)
    .map((g) => g.examQuestionId);
  const correctQIds = graded
    .filter((g) => g.isCorrect)
    .map((g) => g.examQuestionId);

  if (correctQIds.length > 0) {
    await tx.wrongQuestion.updateMany({
      where: {
        studentId: params.studentId,
        examQuestionId: { in: correctQIds },
      },
      data: { lastResult: true, updatedAt: params.submittedAt },
    });
  }

  if (wrongQIds.length > 0) {
    const existingWrong = await tx.wrongQuestion.findMany({
      where: {
        studentId: params.studentId,
        examQuestionId: { in: wrongQIds },
      },
      select: { examQuestionId: true },
    });
    const existingWrongSet = new Set(existingWrong.map((w) => w.examQuestionId));
    const existingWrongIds = wrongQIds.filter((id) => existingWrongSet.has(id));
    const newWrongIds = wrongQIds.filter((id) => !existingWrongSet.has(id));

    if (existingWrongIds.length > 0) {
      await tx.wrongQuestion.updateMany({
        where: {
          studentId: params.studentId,
          examQuestionId: { in: existingWrongIds },
        },
        data: { lastResult: false, updatedAt: params.submittedAt },
      });
    }

    if (newWrongIds.length > 0) {
      await tx.wrongQuestion.createMany({
        data: newWrongIds.map((examQuestionId) => ({
          studentId: params.studentId,
          examQuestionId,
          redoCount: 0,
          lastResult: false,
        })),
        skipDuplicates: true,
      });
    }
  }

  return {
    submitted: true,
    totalScore,
    correctCount,
    totalCount: graded.length,
  };
}

export type ExamCollectionDb = Pick<
  PrismaClient,
  "examQuestion" | "attempt" | "$transaction"
>;

/**
 * 分批独立事务强收进行中的作答，避免 500 人同场收卷塞进单事务触发超时回滚。
 */
export async function collectInProgressAttempts(
  db: ExamCollectionDb,
  examId: number,
  now: Date,
  options?: { concurrency?: number },
): Promise<{ collectedCount: number; failedCount: number }> {
  const [examQuestions, attempts] = await Promise.all([
    db.examQuestion.findMany({
      where: { examId },
      select: { id: true, type: true, answer: true, score: true },
    }),
    db.attempt.findMany({
      where: {
        examId,
        status: "IN_PROGRESS",
        student: { deletedAt: null },
      },
      select: {
        id: true,
        studentId: true,
        elapsedSec: true,
        answerItems: {
          orderBy: { id: "asc" },
          select: { examQuestionId: true, chosen: true },
        },
      },
    }),
  ]);

  if (attempts.length === 0) {
    return { collectedCount: 0, failedCount: 0 };
  }

  const concurrency = Math.max(1, options?.concurrency ?? 5);
  let cursor = 0;
  let collectedCount = 0;
  let failedCount = 0;

  async function worker() {
    while (cursor < attempts.length) {
      const attempt = attempts[cursor++];
      const answersMap = new Map<number, unknown>();
      for (const item of attempt.answerItems) {
        answersMap.set(item.examQuestionId, item.chosen);
      }
      try {
        const res = await db.$transaction((tx) =>
          gradeAndSubmitAttemptInTx(tx, {
            attemptId: attempt.id,
            studentId: attempt.studentId,
            examQuestions,
            answersMap,
            elapsedSec: attempt.elapsedSec,
            submittedAt: now,
          }),
        );
        if (res.submitted) {
          collectedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }
  }

  const workerCount = Math.min(concurrency, attempts.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return { collectedCount, failedCount };
}
