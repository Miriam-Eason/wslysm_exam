import test from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import {
  collectInProgressAttempts,
  DEADLINE_SUBMIT_GRACE_MS,
  gradeAndSubmitAttemptInTx,
  isExamClosed,
  isExamClosedForSubmit,
  type ExamCollectionDb,
} from "./exam-lifecycle";

test("DEADLINE_SUBMIT_GRACE_MS is 60 seconds", () => {
  assert.equal(DEADLINE_SUBMIT_GRACE_MS, 60_000);
});

test("isExamClosed returns false when closedAt and deadline are null", () => {
  assert.equal(isExamClosed({ closedAt: null, deadline: null }, new Date(1000)), false);
});

test("isExamClosed returns true when closedAt is set regardless of future deadline", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  assert.equal(
    isExamClosed(
      {
        closedAt: new Date("2026-12-03T11:59:00Z"),
        deadline: new Date("2026-12-04T12:00:00Z"),
      },
      now,
    ),
    true,
  );
});

test("isExamClosed respects deadline <= now", () => {
  const deadline = new Date("2026-12-03T12:00:00Z");
  assert.equal(
    isExamClosed({ closedAt: null, deadline }, new Date(deadline.getTime() - 1)),
    false,
  );
  assert.equal(isExamClosed({ closedAt: null, deadline }, deadline), true);
  assert.equal(
    isExamClosed({ closedAt: null, deadline }, new Date(deadline.getTime() + 1000)),
    true,
  );
});

test("isExamClosedForSubmit has zero grace for manual closedAt", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  assert.equal(
    isExamClosedForSubmit(
      { closedAt: now, deadline: new Date("2026-12-04T12:00:00Z") },
      now,
    ),
    true,
  );
});

test("isExamClosedForSubmit allows DEADLINE_SUBMIT_GRACE_MS after deadline", () => {
  const deadline = new Date("2026-12-03T12:00:00Z");
  assert.equal(
    isExamClosedForSubmit(
      { closedAt: null, deadline },
      new Date(deadline.getTime() + DEADLINE_SUBMIT_GRACE_MS),
    ),
    false,
  );
  assert.equal(
    isExamClosedForSubmit(
      { closedAt: null, deadline },
      new Date(deadline.getTime() + DEADLINE_SUBMIT_GRACE_MS + 1),
    ),
    true,
  );
});

function createMockTx(options?: {
  claimedCount?: number;
  existingWrongIds?: number[];
  counters?: {
    wrongUpsertCalls: number;
    wrongCreateManyCalls: number;
    wrongUpdateManyCalls: number;
    createdWrongIds: number[];
    updatedWrongToTrue: number[];
    updatedWrongToFalse: number[];
  };
}) {
  const counters = options?.counters ?? {
    wrongUpsertCalls: 0,
    wrongCreateManyCalls: 0,
    wrongUpdateManyCalls: 0,
    createdWrongIds: [],
    updatedWrongToTrue: [],
    updatedWrongToFalse: [],
  };

  const tx = {
    attempt: {
      updateMany: async () => ({ count: options?.claimedCount ?? 1 }),
    },
    answerItem: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }: { data: unknown[] }) => ({ count: data.length }),
    },
    wrongQuestion: {
      upsert: async () => {
        counters.wrongUpsertCalls += 1;
        return {};
      },
      findMany: async () =>
        (options?.existingWrongIds ?? []).map((examQuestionId) => ({ examQuestionId })),
      createMany: async ({
        data,
      }: {
        data: Array<{ examQuestionId: number }>;
      }) => {
        counters.wrongCreateManyCalls += 1;
        counters.createdWrongIds.push(...data.map((d) => d.examQuestionId));
        return { count: data.length };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { examQuestionId: { in: number[] } };
        data: { lastResult: boolean };
      }) => {
        counters.wrongUpdateManyCalls += 1;
        if (data.lastResult) {
          counters.updatedWrongToTrue.push(...where.examQuestionId.in);
        } else {
          counters.updatedWrongToFalse.push(...where.examQuestionId.in);
        }
        return { count: where.examQuestionId.in.length };
      },
    },
  };

  return { tx: tx as unknown as Prisma.TransactionClient, counters };
}

test("gradeAndSubmitAttemptInTx batches WrongQuestion updates and inserts without per-question upsert", async () => {
  const { tx, counters } = createMockTx({ existingWrongIds: [2] });
  const answersMap = new Map<number, unknown>([
    [1, ["A"]], // correct
    [2, ["B"]], // wrong, already in WrongQuestion
    [3, ["C"]], // wrong, new
    // 4 omitted -> unanswered (chosen === null), should NOT enter WrongQuestion
  ]);

  const res = await gradeAndSubmitAttemptInTx(tx, {
    attemptId: 101,
    studentId: 9,
    examQuestions: [
      { id: 1, type: "SINGLE_CHOICE", answer: ["A"], score: 10 },
      { id: 2, type: "SINGLE_CHOICE", answer: ["A"], score: 10 },
      { id: 3, type: "SINGLE_CHOICE", answer: ["A"], score: 10 },
      { id: 4, type: "SINGLE_CHOICE", answer: ["A"], score: 10 },
    ],
    answersMap,
    elapsedSec: 120,
    submittedAt: new Date("2026-12-08T12:00:00Z"),
  });

  assert.equal(res.submitted, true);
  assert.equal(res.totalScore, 10);
  assert.equal(res.correctCount, 1);
  assert.equal(res.totalCount, 4);
  assert.equal(counters.wrongUpsertCalls, 0);
  assert.equal(counters.wrongCreateManyCalls, 1);
  assert.equal(counters.wrongUpdateManyCalls, 2);
  assert.deepEqual(counters.updatedWrongToTrue, [1]);
  assert.deepEqual(counters.updatedWrongToFalse, [2]);
  assert.deepEqual(counters.createdWrongIds, [3]);
});

test("collectInProgressAttempts commits each attempt in its own transaction and isolates failures", async () => {
  let txCount = 0;
  const mockDb = {
    examQuestion: {
      findMany: async () => [
        { id: 1, type: "SINGLE_CHOICE", answer: ["A"], score: 50 },
      ],
    },
    attempt: {
      findMany: async () => [
        {
          id: 1,
          studentId: 11,
          elapsedSec: 60,
          answerItems: [{ examQuestionId: 1, chosen: ["A"] }],
        },
        {
          id: 2,
          studentId: 12,
          elapsedSec: 90,
          answerItems: [{ examQuestionId: 1, chosen: ["B"] }],
        },
        {
          id: 3,
          studentId: 13,
          elapsedSec: 30,
          answerItems: [],
        },
      ],
    },
    $transaction: async <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) => {
      txCount += 1;
      if (txCount === 2) {
        throw new Error("simulated single-attempt error");
      }
      const { tx } = createMockTx();
      return fn(tx);
    },
  } as unknown as ExamCollectionDb;

  const result = await collectInProgressAttempts(
    mockDb,
    55,
    new Date("2026-12-08T12:00:00Z"),
    { concurrency: 2 },
  );

  assert.equal(txCount, 3);
  assert.equal(result.collectedCount, 2);
  assert.equal(result.failedCount, 1);
});
