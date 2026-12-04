// 考试/练习运行生命周期判断与服务端统一交卷判分事务逻辑
import { Prisma, type QuestionType } from "@prisma/client";
import { gradeQuestion } from "@/lib/grading";

/** 仅用于学生端到达截止时间自动交卷时的时钟偏移宽限（手动结束零宽限） */
export const DEADLINE_SUBMIT_GRACE_MS = 15_000;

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

  for (const g of graded) {
    if (!g.isCorrect && g.chosen !== null) {
      await tx.wrongQuestion.upsert({
        where: {
          studentId_examQuestionId: {
            studentId: params.studentId,
            examQuestionId: g.examQuestionId,
          },
        },
        create: {
          studentId: params.studentId,
          examQuestionId: g.examQuestionId,
          redoCount: 0,
          lastResult: false,
        },
        update: {
          lastResult: false,
          updatedAt: params.submittedAt,
        },
      });
    } else if (g.isCorrect) {
      await tx.wrongQuestion.updateMany({
        where: {
          studentId: params.studentId,
          examQuestionId: g.examQuestionId,
        },
        data: { lastResult: true, updatedAt: params.submittedAt },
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

export async function collectInProgressAttemptsInTx(
  tx: Prisma.TransactionClient,
  examId: number,
  now: Date,
): Promise<{ collectedCount: number }> {
  const [examQuestions, attempts] = await Promise.all([
    tx.examQuestion.findMany({
      where: { examId },
      select: { id: true, type: true, answer: true, score: true },
    }),
    tx.attempt.findMany({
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
          select: { examQuestionId: true, chosen: true },
        },
      },
    }),
  ]);

  let collectedCount = 0;
  for (const attempt of attempts) {
    const answersMap = new Map<number, unknown>();
    for (const item of attempt.answerItems) {
      answersMap.set(item.examQuestionId, item.chosen);
    }
    const res = await gradeAndSubmitAttemptInTx(tx, {
      attemptId: attempt.id,
      studentId: attempt.studentId,
      examQuestions,
      answersMap,
      elapsedSec: attempt.elapsedSec,
      submittedAt: now,
    });
    if (res.submitted) {
      collectedCount += 1;
    }
  }

  return { collectedCount };
}
