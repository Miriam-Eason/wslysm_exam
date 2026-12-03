import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildOptionShuffleMapping,
  mapChoiceKeysToCanonical,
  mapChoiceKeysToDisplay,
  orderExamQuestions,
  seededShuffle,
} from "./exam-shuffle";
import { gradeQuestion } from "./grading";

const BASE_OPTIONS = [
  { key: "A", text: "第一项内容" },
  { key: "B", text: "第二项内容" },
  { key: "C", text: "第三项内容" },
  { key: "D", text: "第四项内容" },
];

test("开启 shuffleOptions 时展示 key 严格按 A/B/C/D 重编且内容确定性打乱", () => {
  const m1 = buildOptionShuffleMapping(BASE_OPTIONS, 101, 2026, true);
  const m2 = buildOptionShuffleMapping(BASE_OPTIONS, 101, 2026, true);

  assert.ok(m1.displayOptions);
  assert.deepEqual(
    m1.displayOptions.map((o) => o.key),
    ["A", "B", "C", "D"],
  );
  assert.deepEqual(m1.displayOptions, m2.displayOptions);
  assert.deepEqual(
    new Set(m1.displayOptions.map((o) => o.text)),
    new Set(BASE_OPTIONS.map((o) => o.text)),
  );

  // 支持 2~6 选项重编 A..F
  const sixOpts = [
    ...BASE_OPTIONS,
    { key: "E", text: "第五项内容" },
    { key: "F", text: "第六项内容" },
  ];
  const m6 = buildOptionShuffleMapping(sixOpts, 11, 99, true);
  assert.deepEqual(
    m6.displayOptions?.map((o) => o.key),
    ["A", "B", "C", "D", "E", "F"],
  );

  // 不同 attemptId 之间应能产生不同选项排列（防跨人背字母）
  const arrangements = new Set(
    [1, 2, 3, 4, 5, 6, 7, 8].map((aid) =>
      buildOptionShuffleMapping(BASE_OPTIONS, 101, aid, true)
        .displayOptions!.map((o) => o.text)
        .join("|"),
    ),
  );
  assert.ok(arrangements.size > 1);
});

test("关闭 shuffleOptions 时保留原选项顺序与 key", () => {
  const mapping = buildOptionShuffleMapping(BASE_OPTIONS, 101, 2026, false);
  assert.deepEqual(mapping.displayOptions, BASE_OPTIONS);
  assert.deepEqual(
    mapChoiceKeysToDisplay("SINGLE_CHOICE", ["C"], mapping.canonicalToDisplay),
    ["C"],
  );
  assert.deepEqual(
    mapChoiceKeysToCanonical("SINGLE_CHOICE", ["C"], mapping.displayToCanonical),
    ["C"],
  );
});

test("单选与多选双向映射无损，多选展示字母按升序排列，且与判分完全一致", () => {
  // 寻找一个能使某项发生位置变化的 attemptId
  let targetAttemptId = 1;
  while (true) {
    const candidate = buildOptionShuffleMapping(BASE_OPTIONS, 42, targetAttemptId, true);
    if (candidate.canonicalToDisplay.get("C") !== "C") break;
    targetAttemptId += 1;
  }

  const mapping = buildOptionShuffleMapping(BASE_OPTIONS, 42, targetAttemptId, true);

  // 单选：原题答案是 ["C"]（对应 "第三项内容"）
  const singleDisplayAnswer = mapChoiceKeysToDisplay(
    "SINGLE_CHOICE",
    ["C"],
    mapping.canonicalToDisplay,
  ) as string[];
  assert.equal(singleDisplayAnswer.length, 1);
  const shownText = mapping.displayOptions!.find(
    (o) => o.key === singleDisplayAnswer[0],
  )?.text;
  assert.equal(shownText, "第三项内容");

  const singleCanonical = mapChoiceKeysToCanonical(
    "SINGLE_CHOICE",
    singleDisplayAnswer,
    mapping.displayToCanonical,
  );
  assert.deepEqual(singleCanonical, ["C"]);
  assert.equal(gradeQuestion("SINGLE_CHOICE", ["C"], singleCanonical), true);

  // 选原题字母 "C" 所对应的新错误内容时必须判错
  const wrongCanonical = mapChoiceKeysToCanonical(
    "SINGLE_CHOICE",
    ["C"],
    mapping.displayToCanonical,
  );
  assert.equal(gradeQuestion("SINGLE_CHOICE", ["C"], wrongCanonical), false);

  // 多选：原题答案是 ["D", "A"]，展示层按字母升序，还原后判分为 true
  const multiDisplay = mapChoiceKeysToDisplay(
    "MULTIPLE_CHOICE",
    ["D", "A"],
    mapping.canonicalToDisplay,
  ) as string[];
  assert.equal(multiDisplay.length, 2);
  assert.ok(multiDisplay[0].localeCompare(multiDisplay[1]) < 0);

  const multiCanonical = mapChoiceKeysToCanonical(
    "MULTIPLE_CHOICE",
    multiDisplay,
    mapping.displayToCanonical,
  );
  assert.deepEqual(multiCanonical, ["A", "D"]);
  assert.equal(gradeQuestion("MULTIPLE_CHOICE", ["A", "D"], multiCanonical), true);
});

test("异常或伪造展示 key 不会被静默裁剪成正确答案", () => {
  const mapping = buildOptionShuffleMapping(BASE_OPTIONS, 7, 100, true);
  const displayCorrect = mapChoiceKeysToDisplay(
    "SINGLE_CHOICE",
    ["A"],
    mapping.canonicalToDisplay,
  ) as string[];

  // 单选传入不存在的 "Z"
  const badSingle = mapChoiceKeysToCanonical(
    "SINGLE_CHOICE",
    ["Z"],
    mapping.displayToCanonical,
  );
  assert.equal(gradeQuestion("SINGLE_CHOICE", ["A"], badSingle), false);

  // 多选传入 ["正确展示key", "Z"] 绝不能裁剪成 ["A"] 命中单选/多选答案
  const multiCorrectDisplay = mapChoiceKeysToDisplay(
    "MULTIPLE_CHOICE",
    ["A"],
    mapping.canonicalToDisplay,
  ) as string[];
  const badMulti = mapChoiceKeysToCanonical(
    "MULTIPLE_CHOICE",
    [...multiCorrectDisplay, "Z"],
    mapping.displayToCanonical,
  );
  assert.equal(gradeQuestion("MULTIPLE_CHOICE", ["A"], badMulti), false);

  // 单选传入 ["正确展示key", "Z"] 虽长度 > 1，也确认正常值仍有效
  const okSingle = mapChoiceKeysToCanonical(
    "SINGLE_CHOICE",
    displayCorrect,
    mapping.displayToCanonical,
  );
  assert.equal(gradeQuestion("SINGLE_CHOICE", ["A"], okSingle), true);
});

test("判断题、填空题及空值保持原样透传", () => {
  const mapping = buildOptionShuffleMapping(null, 9, 55, true);
  assert.equal(mapping.displayOptions, null);

  assert.deepEqual(
    mapChoiceKeysToDisplay("TRUE_FALSE", ["T"], mapping.canonicalToDisplay),
    ["T"],
  );
  assert.deepEqual(
    mapChoiceKeysToCanonical("TRUE_FALSE", ["F"], mapping.displayToCanonical),
    ["F"],
  );
  assert.deepEqual(
    mapChoiceKeysToDisplay("FILL_BLANK", [["北京", "京城"]], mapping.canonicalToDisplay),
    [["北京", "京城"]],
  );
  assert.deepEqual(
    mapChoiceKeysToCanonical("FILL_BLANK", ["北京"], mapping.displayToCanonical),
    ["北京"],
  );
  assert.equal(
    mapChoiceKeysToDisplay("SINGLE_CHOICE", null, mapping.canonicalToDisplay),
    null,
  );
  assert.deepEqual(
    mapChoiceKeysToCanonical("MULTIPLE_CHOICE", [], mapping.displayToCanonical),
    [],
  );
});

test("orderExamQuestions 正确处理随机题序与顺序题序", () => {
  const questions = [
    { id: 10, order: 1 },
    { id: 20, order: 2 },
    { id: 30, order: 3 },
    { id: 40, order: 4 },
  ];

  const fixed = orderExamQuestions(questions, false, 999);
  assert.deepEqual(
    fixed.map((q) => ({ id: q.id, displayOrder: q.displayOrder })),
    [
      { id: 10, displayOrder: 1 },
      { id: 20, displayOrder: 2 },
      { id: 30, displayOrder: 3 },
      { id: 40, displayOrder: 4 },
    ],
  );

  const shuffled = orderExamQuestions(questions, true, 999);
  const expectedIds = seededShuffle(questions, 999).map((q) => q.id);
  assert.deepEqual(
    shuffled.map((q) => q.id),
    expectedIds,
  );
  assert.deepEqual(
    shuffled.map((q) => q.displayOrder),
    [1, 2, 3, 4],
  );
});
