import test from "node:test";
import assert from "node:assert/strict";
import {
  selectQuestionsAcrossBanks,
  pickReplacementQuestion,
  type CrossBankCandidate,
} from "./exam-compose";

function makeCandidate(
  id: number,
  bankId: number,
  identityKey: string,
  overrides: Partial<CrossBankCandidate> = {},
): CrossBankCandidate {
  return {
    id,
    bankId,
    bankName: `题库${bankId}`,
    identityKey,
    type: "SINGLE_CHOICE",
    difficulty: "MEDIUM",
    unit: "第一单元",
    knowledgePoint: "知识点A",
    ...overrides,
  };
}

test("cross-bank compose deduplicates identical identityKey and round-robins across banks", () => {
  const candidates: CrossBankCandidate[] = [
    // Bank 1 has 4 questions, including dup-1
    makeCandidate(1, 1, "dup-1"),
    makeCandidate(2, 1, "u-2"),
    makeCandidate(3, 1, "u-3"),
    makeCandidate(4, 1, "u-4"),
    // Bank 2 has dup-1 (same identityKey!) plus 2 unique questions
    makeCandidate(10, 2, "dup-1"),
    makeCandidate(11, 2, "u-11"),
    makeCandidate(12, 2, "u-12"),
  ];

  // Deterministic rng returning 0 so shuffle reverses cleanly / predictably without random variance
  const res = selectQuestionsAcrossBanks(
    candidates,
    [1, 2],
    [{ unit: null, knowledgePoint: null, type: null, difficulty: null, count: 6, score: 2 }],
    () => 0,
  );

  // Total unique is 6 (dup-1 appears only once from bank 1)
  assert.equal(res.totalCount, 6);
  assert.equal(res.totalScore, 12);
  const pickedKeys = res.picks.map((p) => p.identityKey);
  assert.equal(new Set(pickedKeys).size, 6);
  assert.ok(!res.picks.some((p) => p.questionId === 10), "duplicate from bank 2 should be excluded");

  // First 2 picks must hit bank 1 and bank 2 (round-robin)
  assert.equal(res.picks[0].bankId, 1);
  assert.equal(res.picks[1].bankId, 2);
});

test("pickReplacementQuestion excludes selected IDs and duplicate identityKeys", () => {
  const candidates: CrossBankCandidate[] = [
    makeCandidate(1, 1, "k-1"),
    makeCandidate(2, 2, "k-1"), // duplicate of 1
    makeCandidate(3, 2, "k-3"),
  ];

  const picked = pickReplacementQuestion(
    candidates,
    [1, 2],
    { unit: null, knowledgePoint: null, type: "SINGLE_CHOICE", difficulty: "MEDIUM" },
    new Set([1]),
    new Set(["k-1"]),
    () => 0,
  );
  assert.equal(picked?.id, 3);

  const noneLeft = pickReplacementQuestion(
    candidates,
    [1, 2],
    { unit: null, knowledgePoint: null, type: "SINGLE_CHOICE", difficulty: "MEDIUM" },
    new Set([1, 3]),
    new Set(["k-1", "k-3"]),
    () => 0,
  );
  assert.equal(noneLeft, null);
});
