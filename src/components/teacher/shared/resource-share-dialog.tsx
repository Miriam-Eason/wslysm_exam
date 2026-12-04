"use client";

import { useEffect, useMemo, useState } from "react";
import { Building2, CircleHelp, LogOut, Trash2, X } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Avatar } from "@/components/arc/avatar/avatar";
import { Badge } from "@/components/arc/badge/badge";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog";
import {
  MorphSelect,
  type MorphSelectItem,
} from "@/components/arc/morph-select/morph-select";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Skeleton } from "@/components/arc/skeleton/skeleton";
import { useToastStack } from "@/components/arc/toast-stack/toast-stack";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import styles from "./resource-share-dialog.module.css";

function getPermissionTips(resourceKind: "bank" | "paper") {
  if (resourceKind === "bank") {
    return {
      viewer: "可以看题、拿来出卷，收藏后也能让学生刷题，不能改题。",
      manager: "可以增删改题、批量导题，也能拉其他老师当使用者，不能删掉整个题库。",
      department: "这个系部里的所有老师都能看和用，和「使用者」一样，都不能改题。",
    };
  }
  return {
    viewer: "可以看卷、发考试，也可以复制一份自己改，不能动原卷。",
    manager: "可以换题、调顺序和分值，也能拉其他老师当使用者，不能删掉整份试卷。",
    department: "这个系部里的所有老师都能看和用，和「使用者」一样，都不能动原卷。",
  };
}

type ShareOwner = {
  teacherId: number;
  name: string;
  username: string;
  departmentId: number | null;
  departmentName: string | null;
};

type ShareMember = ShareOwner & {
  role: "MANAGER" | "VIEWER";
  createdAt: string;
};

type DepartmentShareItem = {
  departmentId: number;
  name: string;
  createdAt: string;
};

type ShareStatePayload = {
  resourceId: number;
  resourceName: string;
  myTeacherId: number;
  myRole: "OWNER" | "MANAGER" | "VIEWER" | "DEPARTMENT";
  canManageViewers: boolean;
  canManageOwnersScope: boolean;
  owner: ShareOwner;
  members: ShareMember[];
  departmentShares: DepartmentShareItem[];
};

type ShareTargetsPayload = {
  departments: Array<{ id: number; name: string; teacherCount: number }>;
  teachers: Array<{
    id: number;
    name: string;
    username: string;
    departmentId: number | null;
    departmentName: string | null;
  }>;
};

export type ResourceShareDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resourceKind: "bank" | "paper";
  resourceId: number | null;
  resourceName: string;
  onChanged?: (outcome: { left?: boolean }) => Promise<void> | void;
};

export function ResourceShareDialog({
  open,
  onOpenChange,
  resourceKind,
  resourceId,
  resourceName,
  onChanged,
}: ResourceShareDialogProps) {
  const { toast } = useToastStack();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<ShareStatePayload | null>(null);
  const [targets, setTargets] = useState<ShareTargetsPayload | null>(null);

  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<"VIEWER" | "MANAGER">("VIEWER");
  const openKey = open && resourceId ? `${resourceKind}-${resourceId}` : null;
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(openKey);
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    setSelectedTarget(null);
    setSelectedRole("VIEWER");
    setError(null);
    if (openKey) {
      setLoading(true);
      setState(null);
    }
  }

  const apiBase = resourceId
    ? resourceKind === "bank"
      ? `/api/banks/${resourceId}/shares`
      : `/api/papers/${resourceId}/shares`
    : null;

  useEffect(() => {
    if (!open || !resourceId || !apiBase) return;
    let active = true;
    Promise.all([
      fetch(apiBase, { cache: "no-store" }),
      fetch("/api/teacher/share-targets", { cache: "no-store" }),
    ])
      .then(async ([sharesRes, targetsRes]) => {
        const [sharesJson, targetsJson] = await Promise.all([
          sharesRes.json(),
          targetsRes.json(),
        ]);
        if (!sharesRes.ok || !sharesJson.ok) {
          throw new Error(sharesJson?.error?.message ?? "加载共享设置失败");
        }
        if (!targetsRes.ok || !targetsJson.ok) {
          throw new Error(targetsJson?.error?.message ?? "加载教师名单失败");
        }
        if (!active) return;
        setState(sharesJson.data);
        setTargets(targetsJson.data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "加载共享设置失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, resourceId, apiBase]);

  const selectItems = useMemo<MorphSelectItem[]>(() => {
    if (!state || !targets) return [];
    const sharedDeptIds = new Set(state.departmentShares.map((d) => d.departmentId));
    const memberIds = new Set(state.members.map((m) => m.teacherId));
    memberIds.add(state.owner.teacherId);

    const groups: MorphSelectItem[] = [];

    if (state.canManageOwnersScope) {
      const deptOptions = targets.departments
        .filter((d) => !sharedDeptIds.has(d.id))
        .map((d) => ({
          value: `dept:${d.id}`,
          label: d.name,
          icon: <Building2 size={15} strokeWidth={1.75} aria-hidden="true" />,
          meta: `${d.teacherCount} 人`,
          keywords: `${d.name} 系部 群组 整组`,
        }));
      if (deptOptions.length > 0) {
        groups.push({ label: "系部群组（整组只读）", options: deptOptions });
      }
    }

    const teachersByDept = new Map<
      string,
      Array<ShareTargetsPayload["teachers"][number]>
    >();
    for (const t of targets.teachers) {
      if (memberIds.has(t.id)) continue;
      const groupName = t.departmentName ?? "未分配系部";
      const list = teachersByDept.get(groupName) ?? [];
      list.push(t);
      teachersByDept.set(groupName, list);
    }

    for (const [deptLabel, list] of teachersByDept.entries()) {
      groups.push({
        label: deptLabel,
        options: list.map((t) => ({
          value: `teacher:${t.id}`,
          label: t.name,
          icon: (
            <span className={styles.optionAvatar} aria-hidden="true">
              {t.name.trim()[0]?.toUpperCase() ?? "师"}
            </span>
          ),
          meta: `@${t.username}`,
          keywords: `${deptLabel} ${t.username} ${t.name}`,
        })),
      });
    }

    return groups;
  }, [state, targets]);

  const isDeptSelected = Boolean(selectedTarget?.startsWith("dept:"));

  async function handleAdd() {
    if (!apiBase || !selectedTarget || busy) return;
    setBusy(true);
    setError(null);
    try {
      const payload = selectedTarget.startsWith("dept:")
        ? { kind: "department" as const, departmentId: Number(selectedTarget.slice(5)) }
        : {
            kind: "teacher" as const,
            teacherId: Number(selectedTarget.slice(8)),
            role: state?.canManageOwnersScope ? selectedRole : ("VIEWER" as const),
          };
      const res = await fetch(apiBase, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "添加失败");
      setState(json.data);
      setSelectedTarget(null);
      toast({ type: "success", title: "已更新共享范围" });
      await onChanged?.({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "添加失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(teacherId: number, role: "MANAGER" | "VIEWER") {
    if (!apiBase || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiBase, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teacherId, role }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "更新权限失败");
      setState(json.data);
      toast({ type: "success", title: "已更新成员权限" });
      await onChanged?.({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新权限失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveDepartment(departmentId: number) {
    if (!apiBase || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiBase, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "department", departmentId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "移除失败");
      if (json.data?.left) {
        onOpenChange(false);
        await onChanged?.({ left: true });
        return;
      }
      setState(json.data);
      toast({ type: "success", title: "已移除系部共享" });
      await onChanged?.({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "移除失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveMember(teacherId: number, isSelfLeave: boolean) {
    if (!apiBase || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(apiBase, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "teacher", teacherId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "移除失败");
      if (json.data?.left) {
        toast({ type: "success", title: "已退出该共享协作" });
        onOpenChange(false);
        await onChanged?.({ left: true });
        return;
      }
      setState(json.data);
      toast({ type: "success", title: isSelfLeave ? "已退出共享" : "已移除协作成员" });
      await onChanged?.({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  const kindLabel = resourceKind === "bank" ? "题库" : "试卷";
  const tips = getPermissionTips(resourceKind);
  const dialogDescription =
    resourceKind === "bank"
      ? "分享给整个系部或指定老师，方便大家一起看题或用卷。"
      : "分享给整个系部或指定老师，方便大家一起看卷或发考试。";

  const permissionGuideNode = (
    <div className={styles.permissionGuide}>
      <div className={styles.permissionGuideItem}>
        <span className={styles.permissionGuideTitle}>系部</span>
        <span className={styles.permissionGuideText}>{tips.department}</span>
      </div>
      <div className={styles.permissionGuideItem}>
        <span className={styles.permissionGuideTitle}>使用者</span>
        <span className={styles.permissionGuideText}>{tips.viewer}</span>
      </div>
      <div className={styles.permissionGuideItem}>
        <span className={styles.permissionGuideTitle}>管理者</span>
        <span className={styles.permissionGuideText}>{tips.manager}</span>
      </div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={`共享设置：${state?.resourceName ?? resourceName}`}
        description={dialogDescription}
        className={styles.shareDialog}
      >
        <div className={styles.content}>
          {error && (
            <Alert tone="danger" title="操作提示" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          {loading || !state ? (
            <div className={styles.skeletonList}>
              <Skeleton avatar lines={3} label="正在加载共享设置" />
            </div>
          ) : (
            <>
              {state.canManageViewers && (
                <div className={styles.addSection}>
                  <div className={styles.sectionHeader}>
                    <span className={styles.sectionLabel}>
                      {state.canManageOwnersScope
                        ? "添加系部群组或教师"
                        : "添加使用者（仅归属者可添加管理者或系部群组）"}
                    </span>
                    <Tooltip side="bottom" content={permissionGuideNode}>
                      <button type="button" className={styles.helpTrigger}>
                        <CircleHelp size={13} strokeWidth={1.75} aria-hidden="true" />
                        <span>权限说明</span>
                      </button>
                    </Tooltip>
                  </div>
                  <div className={styles.addRow}>
                    <div className={styles.targetSelectWrap}>
                      <MorphSelect
                        label="选择共享对象"
                        hideLabel
                        items={selectItems}
                        value={selectedTarget}
                        onValueChange={(v) => setSelectedTarget(v)}
                        placeholder={
                          state.canManageOwnersScope
                            ? "搜索系部或教师姓名"
                            : "搜索教师姓名或账号"
                        }
                        searchable
                        searchPlaceholder="输入姓名、账号或系部"
                        panelWidth={320}
                        maxListHeight={260}
                        disabled={busy || selectItems.length === 0}
                        className={styles.targetSelect}
                      />
                    </div>

                    {state.canManageOwnersScope && !isDeptSelected && (
                      <SegmentedControl
                        label="成员角色"
                        className={styles.roleSegmented}
                        value={selectedRole}
                        onValueChange={(v) => setSelectedRole(v as "VIEWER" | "MANAGER")}
                        options={[
                          { value: "VIEWER", label: "使用者", tooltip: tips.viewer },
                          { value: "MANAGER", label: "管理者", tooltip: tips.manager },
                        ]}
                      />
                    )}

                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      className={styles.addBtn}
                      disabled={!selectedTarget || busy}
                      loading={busy}
                      onClick={() => void handleAdd()}
                    >
                      添加
                    </Button>
                  </div>
                </div>
              )}

              <div className={styles.listSection}>
                <div className={styles.sectionTitleGroup}>
                  <span className={styles.sectionLabel}>系部群组</span>
                  <Tooltip side="top" content={tips.department}>
                    <button
                      type="button"
                      className={styles.helpIconBtn}
                      aria-label="系部权限说明"
                    >
                      <CircleHelp size={13} strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
                {state.departmentShares.length === 0 ? (
                  <p className={styles.emptyHint}>暂未向任何系部群组开放</p>
                ) : (
                  <div className={styles.deptChipList}>
                    {state.departmentShares.map((d) => (
                      <span key={d.departmentId} className={styles.deptChip}>
                        <Building2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        <span>{d.name}</span>
                        {state.canManageOwnersScope && (
                          <button
                            type="button"
                            className={styles.deptChipRemove}
                            aria-label={`移除 ${d.name} 群组共享`}
                            disabled={busy}
                            onClick={() => void handleRemoveDepartment(d.departmentId)}
                          >
                            <X size={12} strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className={styles.listSection}>
                <span className={styles.sectionLabel}>
                  协作成员（共 {1 + state.members.length} 人）
                </span>
                <div className={styles.membersScroll}>
                  <div className={styles.memberRow}>
                    <div className={styles.memberIdentity}>
                      <Avatar name={state.owner.name} size="sm" />
                      <div className={styles.memberText}>
                        <div className={styles.memberNameRow}>
                          <span className={styles.memberName}>{state.owner.name}</span>
                          <Badge color="sky" size="sm">归属者</Badge>
                        </div>
                        <span className={styles.memberMeta}>
                          @{state.owner.username} · {state.owner.departmentName ?? "未分配系部"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {state.members.map((m) => {
                    const isSelf = m.teacherId === state.myTeacherId;
                    const canToggleRole = state.canManageOwnersScope;
                    const canRemoveOther =
                      !isSelf &&
                      (state.canManageOwnersScope ||
                        (state.canManageViewers && m.role === "VIEWER"));

                    return (
                      <div key={m.teacherId} className={styles.memberRow}>
                        <div className={styles.memberIdentity}>
                          <Avatar name={m.name} size="sm" />
                          <div className={styles.memberText}>
                            <div className={styles.memberNameRow}>
                              <span className={styles.memberName}>{m.name}</span>
                              {isSelf && <Badge tone="neutral">本人</Badge>}
                              {!canToggleRole && (
                                <Tooltip
                                  content={
                                    m.role === "MANAGER" ? tips.manager : tips.viewer
                                  }
                                >
                                  <span tabIndex={0} className={styles.roleBadgeTrigger}>
                                    <Badge tone={m.role === "MANAGER" ? "info" : "neutral"}>
                                      {m.role === "MANAGER" ? "管理者" : "使用者"}
                                    </Badge>
                                  </span>
                                </Tooltip>
                              )}
                            </div>
                            <span className={styles.memberMeta}>
                              @{m.username} · {m.departmentName ?? "未分配系部"}
                            </span>
                          </div>
                        </div>

                        <div className={styles.memberActions}>
                          {canToggleRole && (
                            <SegmentedControl
                              label={`${m.name} 权限角色`}
                              value={m.role}
                              onValueChange={(next) => {
                                if (!busy) {
                                  void handleRoleChange(m.teacherId, next as "MANAGER" | "VIEWER");
                                }
                              }}
                              options={[
                                { value: "VIEWER", label: "使用者", tooltip: tips.viewer },
                                { value: "MANAGER", label: "管理者", tooltip: tips.manager },
                              ]}
                            />
                          )}

                          {canRemoveOther && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`移除 ${m.name}`}
                              disabled={busy}
                              onClick={() => void handleRemoveMember(m.teacherId, false)}
                            >
                              <Trash2 size={14} strokeWidth={1.75} aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className={styles.footer}>
                <p className={styles.footerNote}>
                  共享对象会在「共享」列表看到该{kindLabel}，收藏后可用于组卷或刷题。
                </p>
                {(state.myRole === "MANAGER" || state.myRole === "VIEWER") && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleRemoveMember(state.myTeacherId, true)}
                  >
                    <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
                    退出共享
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
