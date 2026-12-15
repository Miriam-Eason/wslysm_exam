export type DisplaySubjectInput = {
  id: number;
  name: string;
  rawName?: string;
  departmentName?: string | null;
  color: string;
  isOwnDepartment?: boolean;
};

/**
 * 按当前实际可见的科目集合计算展示名称：
 * 仅当可见集合内出现同名科目且存在系部名时，附带「（系部名）」消歧，否则还原为原始科目名。
 */
export function buildDisplaySubjects<T extends DisplaySubjectInput>(items: readonly T[]): T[] {
  const nameCounts = new Map<string, number>();
  for (const item of items) {
    const baseName = item.rawName ?? item.name;
    nameCounts.set(baseName, (nameCounts.get(baseName) ?? 0) + 1);
  }

  return items.map((item) => {
    const baseName = item.rawName ?? item.name;
    const hasDup = (nameCounts.get(baseName) ?? 0) > 1;
    const displayName =
      hasDup && item.departmentName ? `${baseName}（${item.departmentName}）` : baseName;
    return {
      ...item,
      name: displayName,
      rawName: baseName,
    };
  });
}

export type FilterableSubjectSource = {
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  subjectDepartmentName?: string | null;
};

export function deriveFilterSubjectsFromItems(items: readonly FilterableSubjectSource[]): {
  subjects: Array<{
    id: number;
    name: string;
    rawName: string;
    departmentName: string | null;
    color: string;
  }>;
  hasUncategorized: boolean;
} {
  const byId = new Map<
    number,
    {
      id: number;
      name: string;
      rawName: string;
      departmentName: string | null;
      color: string;
    }
  >();
  let hasUncategorized = false;

  for (const item of items) {
    if (item.subjectId !== null && item.subject) {
      if (!byId.has(item.subjectId)) {
        byId.set(item.subjectId, {
          id: item.subjectId,
          name: item.subject,
          rawName: item.subject,
          departmentName: item.subjectDepartmentName ?? null,
          color: item.subjectColor ?? "#007aff",
        });
      }
    } else if (item.subjectId === null && !item.subject) {
      hasUncategorized = true;
    }
  }

  const sorted = Array.from(byId.values()).sort((a, b) =>
    a.rawName.localeCompare(b.rawName, "zh-CN"),
  );

  return {
    subjects: buildDisplaySubjects(sorted),
    hasUncategorized,
  };
}
