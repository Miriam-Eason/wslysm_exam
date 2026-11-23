"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { TeacherFormDialog } from "@/components/admin/teachers/teacher-form-dialog";

type DepartmentOption = { id: number; name: string };

type Teacher = {
  id: number;
  username: string;
  name: string;
  isAdmin: boolean;
  departmentId: number | null;
  departmentName: string | null;
  classCount: number;
  teachingCount: number;
  bankCount: number;
  examCount: number;
};

export function TeacherTable({
  teachers,
  departments,
  currentUserId,
}: {
  teachers: Teacher[];
  departments: DepartmentOption[];
  currentUserId: number;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<Teacher | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [targetDeptId, setTargetDeptId] = useState<number>(departments[0]?.id ?? 0);
  const [migrateResources, setMigrateResources] = useState(true);
  const [busy, setBusy] = useState(false);

  const allSelected = teachers.length > 0 && selectedIds.length === teachers.length;

  function toggleAll(checked: boolean) {
    setSelectedIds(checked ? teachers.map((t) => t.id) : []);
  }

  async function handleDelete() {
    if (!target) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/teachers/${target.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已删除教师「${target.name}」`);
      setTarget(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleTransfer() {
    if (selectedIds.length === 0 || !targetDeptId) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teachers/transfer-department", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teacherIds: selectedIds,
          departmentId: targetDeptId,
          migrateResources,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "划转失败");
      toast.success(
        `已划转 ${json.data.updatedTeachers} 名教师至「${json.data.departmentName}」${
          migrateResources
            ? `（迁移题库 ${json.data.migratedBanks} / 试卷 ${json.data.migratedPapers}）`
            : ""
        }`,
      );
      setSelectedIds([]);
      setTransferOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "划转失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {selectedIds.length > 0 && (
          <Button
            variant="outline"
            onClick={() => {
              setTargetDeptId(departments[0]?.id ?? 0);
              setMigrateResources(true);
              setTransferOpen(true);
            }}
            disabled={departments.length === 0}
          >
            <ArrowRightLeft className="size-4" />
            批量划转系部 ({selectedIds.length})
          </Button>
        )}
        <TeacherFormDialog departments={departments} />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-12">
                <Checkbox
                  checked={allSelected}
                  onChange={(e) => toggleAll(e.target.checked)}
                  aria-label="全选教师"
                />
              </TableHead>
              <TableHead>账号</TableHead>
              <TableHead>姓名</TableHead>
              <TableHead>所属系部</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>班级 / 授课</TableHead>
              <TableHead>题库 / 考试</TableHead>
              <TableHead className="w-24 text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {teachers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-on-surface-variant">
                  暂无教师账号
                </TableCell>
              </TableRow>
            ) : (
              teachers.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.includes(t.id)}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds((prev) => [...prev, t.id]);
                        else setSelectedIds((prev) => prev.filter((id) => id !== t.id));
                      }}
                      aria-label={`选择 ${t.name}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium tabular-nums">{t.username}</TableCell>
                  <TableCell>
                    {t.name}
                    {t.id === currentUserId && (
                      <span className="ml-1.5 text-xs text-on-surface-variant">（我）</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {t.departmentName ? (
                      <Badge variant="neutral">{t.departmentName}</Badge>
                    ) : (
                      <span className="text-xs text-on-surface-variant">未分配</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={t.isAdmin ? "primary" : "neutral"}>
                      {t.isAdmin ? "超级管理员" : "教师"}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums text-on-surface-variant">
                    {t.classCount} / {t.teachingCount}
                  </TableCell>
                  <TableCell className="tabular-nums text-on-surface-variant">
                    {t.bankCount} / {t.examCount}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <TeacherFormDialog teacher={t} departments={departments} />
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`删除 ${t.name}`}
                        disabled={t.id === currentUserId}
                        onClick={() => setTarget(t)}
                      >
                        <Trash2 className="size-4 text-danger" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* 批量划转系部弹窗 */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>批量划转所属系部</DialogTitle>
            <DialogDescription>
              已选择 {selectedIds.length} 名教师。划转后将按新系部进行共享资源协同。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="transferDept">目标系部</Label>
              <Select
                id="transferDept"
                value={String(targetDeptId)}
                onChange={(e) => setTargetDeptId(Number(e.target.value))}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <label className="flex items-start gap-2.5 text-sm text-on-surface">
              <Checkbox
                checked={migrateResources}
                onChange={(e) => setMigrateResources(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                同步迁移所选教师名下的题库与试卷至新系部（自动匹配/创建同名科目，并清理原系部同事收藏）
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>
              取消
            </Button>
            <Button type="button" disabled={busy} onClick={handleTransfer}>
              {busy ? "划转中…" : "确认划转"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除教师「{target?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              若该教师创建过班级 / 题库 / 试卷 / 考试，需先转移或清理，否则无法删除。此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDelete();
              }}
              disabled={busy}
            >
              {busy ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
