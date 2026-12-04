import type { AvatarGroupMember } from "@/components/arc/avatar-group/avatar-group";

export type SharePreviewMember = {
  teacherId: number;
  name: string;
  departmentName: string | null;
  role: "MANAGER" | "VIEWER";
};

/**
 * 组装 AvatarGroup 成员列表：确保 name 唯一（重名时附带系部名或编号），用于 key 与悬浮提示。
 */
export function buildCollaboratorAvatars(
  owner: { name: string; departmentName?: string | null },
  members: SharePreviewMember[],
): AvatarGroupMember[] {
  const all = [
    {
      keyId: 0,
      rawName: owner.name,
      dept: owner.departmentName ?? null,
      suffix: "归属",
    },
    ...members.map((m) => ({
      keyId: m.teacherId,
      rawName: m.name,
      dept: m.departmentName,
      suffix: m.role === "MANAGER" ? "管理" : "使用",
    })),
  ];

  const counts = new Map<string, number>();
  for (const item of all) {
    counts.set(item.rawName, (counts.get(item.rawName) ?? 0) + 1);
  }

  const used = new Set<string>();
  return all.map((item) => {
    let display =
      (counts.get(item.rawName) ?? 0) > 1
        ? `${item.rawName} (${item.dept ?? item.suffix})`
        : item.rawName;
    if (used.has(display)) {
      display = `${display} #${item.keyId}`;
    }
    used.add(display);
    return { name: display };
  });
}

/**
 * 生成题库/试卷列表行的共享状态摘要文本
 */
export function formatShareSummaryText(params: {
  origin: "own" | "saved" | "shared";
  accessRole: "OWNER" | "MANAGER" | "VIEWER" | "DEPARTMENT";
  ownerName: string;
  departmentShareNames: string[];
  memberCount: number;
}): string {
  const { origin, accessRole, ownerName, departmentShareNames, memberCount } = params;
  if (origin === "own" || accessRole === "OWNER") {
    const parts: string[] = [];
    if (departmentShareNames.length > 0) {
      parts.push(
        departmentShareNames.length === 1
          ? `${departmentShareNames[0]}群组`
          : `${departmentShareNames.length} 个系部`,
      );
    }
    if (memberCount > 0) {
      parts.push(`${memberCount} 位协作者`);
    }
    return parts.length > 0 ? parts.join(" · ") : "私有";
  }

  if (accessRole === "MANAGER") return `管理者 · ${ownerName}`;
  if (accessRole === "VIEWER") return `使用者 · ${ownerName}`;
  return `系部共享 · ${ownerName}`;
}
