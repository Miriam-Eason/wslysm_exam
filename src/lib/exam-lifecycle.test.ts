import test from "node:test";
import assert from "node:assert/strict";
import {
  DEADLINE_SUBMIT_GRACE_MS,
  isExamClosed,
  isExamClosedForSubmit,
} from "./exam-lifecycle";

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
