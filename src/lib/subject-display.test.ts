import test from "node:test";
import assert from "node:assert/strict";
import { buildDisplaySubjects, deriveFilterSubjectsFromItems } from "./subject-display";

test("buildDisplaySubjects removes department suffix when visible subset has unique names", () => {
  const result = buildDisplaySubjects([
    {
      id: 10,
      name: "初级经济法（教务处）",
      rawName: "初级经济法",
      departmentName: "教务处",
      color: "#ff2d55",
      isOwnDepartment: false,
    },
    {
      id: 20,
      name: "会计基础模仿补充题库",
      rawName: "会计基础模仿补充题库",
      departmentName: "教务处",
      color: "#00c7be",
      isOwnDepartment: false,
    },
  ]);

  assert.deepEqual(
    result.map((s) => ({ id: s.id, name: s.name, rawName: s.rawName })),
    [
      { id: 10, name: "初级经济法", rawName: "初级经济法" },
      { id: 20, name: "会计基础模仿补充题库", rawName: "会计基础模仿补充题库" },
    ],
  );
});

test("buildDisplaySubjects adds department disambiguation only when duplicate rawName exists in subset", () => {
  const result = buildDisplaySubjects([
    {
      id: 1,
      name: "初级经济法",
      rawName: "初级经济法",
      departmentName: "升学部",
      color: "#ff2d55",
      isOwnDepartment: true,
    },
    {
      id: 10,
      name: "初级经济法",
      rawName: "初级经济法",
      departmentName: "教务处",
      color: "#ff2d55",
      isOwnDepartment: false,
    },
  ]);

  assert.deepEqual(
    result.map((s) => s.name),
    ["初级经济法（升学部）", "初级经济法（教务处）"],
  );
});

test("deriveFilterSubjectsFromItems deduplicates subjects, tracks uncategorized, and disambiguates duplicates", () => {
  const { subjects, hasUncategorized } = deriveFilterSubjectsFromItems([
    {
      subjectId: 10,
      subject: "初级经济法",
      subjectColor: "#ff2d55",
      subjectDepartmentName: "教务处",
    },
    {
      subjectId: 10,
      subject: "初级经济法",
      subjectColor: "#ff2d55",
      subjectDepartmentName: "教务处",
    },
    {
      subjectId: 11,
      subject: "初级经济法",
      subjectColor: "#007aff",
      subjectDepartmentName: "升学部",
    },
  ]);

  assert.equal(hasUncategorized, false);
  assert.deepEqual(
    subjects.map((s) => ({ id: s.id, name: s.name })),
    [
      { id: 10, name: "初级经济法（教务处）" },
      { id: 11, name: "初级经济法（升学部）" },
    ],
  );

  const withUncat = deriveFilterSubjectsFromItems([
    {
      subjectId: null,
      subject: null,
      subjectColor: null,
    },
  ]);
  assert.equal(withUncat.subjects.length, 0);
  assert.equal(withUncat.hasUncategorized, true);
});
