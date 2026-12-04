"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Building2, GitMerge, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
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

export type AdminDeptRow = {
  id: number;
  name: string;
  sortOrder: number;
  teacherCount: number;
  subjectCount: number;
  bankCount: number;
  paperCount: number;
};

export type AdminSubjectRow = {
  id: number;
  departmentId: number;
  departmentName: string;
  name: string;
  color: string;
  sortOrder: number;
  bankCount: number;
  paperCount: number;
  examCount: number;
};

export function DepartmentsClient({
  departments,
  subjects,
}: {
  departments: AdminDeptRow[];
  subjects: AdminSubjectRow[];
}) {
  const router = useRouter();
  const [selectedDeptId, setSelectedDeptId] = useState<number | "all">(
    departments[0]?.id ?? "all",
  );
  const [subjectQuery, setSubjectQuery] = useState("");
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>([]);

  // 系部弹窗
  const [deptDialogOpen, setDeptDialogOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<AdminDeptRow | null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptSort, setDeptSort] = useState("0");
  const [deletingDept, setDeletingDept] = useState<AdminDeptRow | null>(null);

  // 科目弹窗
  const [subDialogOpen, setSubDialogOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<AdminSubjectRow | null>(null);
  const [subDeptId, setSubDeptId] = useState<number>(departments[0]?.id ?? 0);
  const [subName, setSubName] = useState("");
  const [subColor, setSubColor] = useState("#007aff");
  const [deletingSub, setDeletingSub] = useState<AdminSubjectRow | null>(null);

  // 合并科目弹窗
  const [mergeOpen, setMergeOpen] = useState(false);
  const [targetSubId, setTargetSubId] = useState<number>(0);

  const [busy, setBusy] = useState(false);

  const filteredSubjects = subjects.filter((s) => {
    if (selectedDeptId !== "all" && s.departmentId !== selectedDeptId) return false;
    if (subjectQuery.trim()) {
      return s.name.toLowerCase().includes(subjectQuery.trim().toLowerCase());
    }
    return true;
  });

  const selectedSubjects = subjects.filter((s) => selectedSubjectIds.includes(s.id));
  const mergeDeptId = selectedSubjects[0]?.departmentId ?? null;
  const sameDeptForMerge =
    selectedSubjects.length >= 2 &&
    selectedSubjects.every((s) => s.departmentId === mergeDeptId);

  function openCreateDept() {
    setEditingDept(null);
    setDeptName("");
    setDeptSort("0");
    setDeptDialogOpen(true);
  }

  function openEditDept(d: AdminDeptRow) {
    setEditingDept(d);
    setDeptName(d.name);
    setDeptSort(String(d.sortOrder));
    setDeptDialogOpen(true);
  }

  async function saveDept(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editingDept ? `/api/admin/departments/${editingDept.id}` : "/api/admin/departments";
      const res = await fetch(url, {
        method: editingDept ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: deptName.trim(), sortOrder: Number(deptSort) || 0 }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      toast.success(editingDept ? "系部已更新" : "已新建系部");
      setDeptDialogOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteDept() {
    if (!deletingDept) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/departments/${deletingDept.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已删除系部「${deletingDept.name}」`);
      setDeletingDept(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  function openCreateSub() {
    setEditingSub(null);
    setSubDeptId(selectedDeptId === "all" ? (departments[0]?.id ?? 0) : selectedDeptId);
    setSubName("");
    setSubColor("#007aff");
    setSubDialogOpen(true);
  }

  function openEditSub(s: AdminSubjectRow) {
    setEditingSub(s);
    setSubDeptId(s.departmentId);
    setSubName(s.name);
    setSubColor(s.color);
    setSubDialogOpen(true);
  }

  async function saveSubject(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const url = editingSub ? `/api/admin/subjects/${editingSub.id}` : "/api/admin/subjects";
      const payload = editingSub
        ? { departmentId: subDeptId, name: subName.trim(), color: subColor }
        : { departmentId: subDeptId, name: subName.trim(), color: subColor };
      const res = await fetch(url, {
        method: editingSub ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      if (json.data?.renamedTo) {
        toast.warning(
          `目标系部存在同名科目，已自动重命名为「${json.data.renamedTo}」，请尽快修改名称或合并`,
          { duration: 8000 },
        );
      } else if (json.data?.movedDepartment) {
        toast.success(
          `科目已划转至新系部（同步迁移题库 ${json.data.updatedBanks ?? 0} / 试卷 ${json.data.updatedPapers ?? 0}）`,
        );
      } else {
        toast.success(editingSub ? "科目已更新" : "已新建科目");
      }
      setSubDialogOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteSub() {
    if (!deletingSub) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/subjects/${deletingSub.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "删除失败");
      toast.success(`已删除科目「${deletingSub.name}」`);
      setDeletingSub(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  function openMergeDialog() {
    if (!sameDeptForMerge) {
      toast.error("请选择同一系部下的至少 2 个科目进行合并");
      return;
    }
    setTargetSubId(selectedSubjects[0].id);
    setMergeOpen(true);
  }

  async function confirmMerge() {
    const sourceSubjectIds = selectedSubjects.filter((s) => s.id !== targetSubId).map((s) => s.id);
    if (sourceSubjectIds.length === 0) {
      toast.error("请保留至少一个待合并源科目");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/subjects/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetSubjectId: targetSubId, sourceSubjectIds }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "合并失败");
      toast.success(
        `已将 ${json.data.mergedCount} 个科目合并至「${json.data.targetSubjectName}」（更新题库 ${json.data.updatedBanks} / 试卷 ${json.data.updatedPapers} / 考试 ${json.data.updatedExams}）`,
      );
      setSelectedSubjectIds([]);
      setMergeOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "合并失败");
    } finally {
      setBusy(false);
    }
  }

  const mergeTarget = selectedSubjects.find((s) => s.id === targetSubId);
  const mergeSources = selectedSubjects.filter((s) => s.id !== targetSubId);
  const impactBanks = mergeSources.reduce((acc, s) => acc + s.bankCount, 0);
  const impactPapers = mergeSources.reduce((acc, s) => acc + s.paperCount, 0);
  const impactExams = mergeSources.reduce((acc, s) => acc + s.examCount, 0);

  return (
    <div className="flex flex-col gap-8">
      {/* 系部管理区 */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">系部管理</h2>
            <p className="text-xs text-on-surface-variant">同系部教师共享可见范围为「系部共享」的题库与试卷。</p>
          </div>
          <Button onClick={openCreateDept}>
            <Plus className="size-4" />
            新建系部
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <Card key={d.id} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-primary-container text-primary">
                    <Building2 className="size-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-on-surface">{d.name}</h3>
                    <p className="text-xs text-on-surface-variant">排序 {d.sortOrder}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`编辑 ${d.name}`}
                    onClick={() => openEditDept(d)}
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`删除 ${d.name}`}
                    onClick={() => setDeletingDept(d)}
                  >
                    <Trash2 className="size-4 text-danger" />
                  </Button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-surface-container-low p-3 text-center">
                <div>
                  <p className="text-base font-bold tabular-nums">{d.teacherCount}</p>
                  <p className="text-[11px] text-on-surface-variant">教师</p>
                </div>
                <div>
                  <p className="text-base font-bold tabular-nums">{d.subjectCount}</p>
                  <p className="text-[11px] text-on-surface-variant">科目</p>
                </div>
                <div>
                  <p className="text-base font-bold tabular-nums">{d.bankCount}</p>
                  <p className="text-[11px] text-on-surface-variant">题库</p>
                </div>
                <div>
                  <p className="text-base font-bold tabular-nums">{d.paperCount}</p>
                  <p className="text-[11px] text-on-surface-variant">试卷</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* 科目字典管理区 */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">科目字典与合并</h2>
            <p className="text-xs text-on-surface-variant">
              勾选同系部下多个同义科目可合并为一个标准科目，题库、试卷与考试自动迁移关联。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedSubjectIds.length >= 2 && (
              <Button variant="outline" onClick={openMergeDialog} disabled={!sameDeptForMerge}>
                <GitMerge className="size-4" />
                合并选中科目 ({selectedSubjectIds.length})
              </Button>
            )}
            <Button onClick={openCreateSub} disabled={departments.length === 0}>
              <Plus className="size-4" />
              新建科目
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={String(selectedDeptId)}
            onChange={(e) => {
              const v = e.target.value;
              setSelectedDeptId(v === "all" ? "all" : Number(v));
              setSelectedSubjectIds([]);
            }}
            className="w-48"
          >
            <option value="all">全部系部</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>

          <Input
            value={subjectQuery}
            onChange={(e) => setSubjectQuery(e.target.value)}
            placeholder="搜索科目名称"
            className="max-w-xs"
          />

          {selectedSubjectIds.length > 0 && !sameDeptForMerge && (
            <span className="text-xs text-danger">仅支持合并同一系部内的科目</span>
          )}
        </div>

        <div className="overflow-x-auto rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12">选</TableHead>
                <TableHead>科目名称</TableHead>
                <TableHead>所属系部</TableHead>
                <TableHead>题库 / 试卷 / 考试</TableHead>
                <TableHead className="w-24 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSubjects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-on-surface-variant">
                    暂无匹配的科目
                  </TableCell>
                </TableRow>
              ) : (
                filteredSubjects.map((s) => {
                  const checked = selectedSubjectIds.includes(s.id);
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <Checkbox
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedSubjectIds((prev) => [...prev, s.id]);
                            } else {
                              setSelectedSubjectIds((prev) => prev.filter((id) => id !== s.id));
                            }
                          }}
                        />
                      </TableCell>
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="inline-block size-2.5 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          {s.name}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{s.departmentName}</Badge>
                      </TableCell>
                      <TableCell className="tabular-nums text-on-surface-variant">
                        {s.bankCount} / {s.paperCount} / {s.examCount}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`编辑 ${s.name}`}
                            onClick={() => openEditSub(s)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`删除 ${s.name}`}
                            onClick={() => setDeletingSub(s)}
                          >
                            <Trash2 className="size-4 text-danger" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* 新建 / 编辑系部 */}
      <Dialog open={deptDialogOpen} onOpenChange={setDeptDialogOpen}>
        <DialogContent>
          <form onSubmit={saveDept} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{editingDept ? "编辑系部" : "新建系部"}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="deptName">系部名称</Label>
                <Input
                  id="deptName"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  required
                  maxLength={80}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="deptSort">排序权重</Label>
                <Input
                  id="deptSort"
                  type="number"
                  min={0}
                  value={deptSort}
                  onChange={(e) => setDeptSort(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDeptDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除系部确认 */}
      <AlertDialog open={!!deletingDept} onOpenChange={(o) => !o && setDeletingDept(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除系部「{deletingDept?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              若系部下仍存在教师、科目、题库或试卷，系统将拦截删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirmDeleteDept();
              }}
            >
              {busy ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 新建 / 编辑科目 */}
      <Dialog open={subDialogOpen} onOpenChange={setSubDialogOpen}>
        <DialogContent>
          <form onSubmit={saveSubject} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{editingSub ? "编辑科目" : "新建科目"}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="subDept">所属系部</Label>
                <Select
                  id="subDept"
                  value={String(subDeptId)}
                  onChange={(e) => setSubDeptId(Number(e.target.value))}
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
                {editingSub && subDeptId !== editingSub.departmentId && (
                  <p className="text-xs text-warning">
                    将同步迁移 {editingSub.bankCount} 个题库与 {editingSub.paperCount}{" "}
                    份试卷至目标系部；若目标系部已存在同名科目，将自动附加老师姓名后缀。
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="subName">科目名称</Label>
                <Input
                  id="subName"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  required
                  maxLength={60}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="subColor">标识色</Label>
                <div className="flex items-center gap-2">
                  <input
                    id="subColor"
                    type="color"
                    value={subColor}
                    onChange={(e) => setSubColor(e.target.value)}
                    className="h-10 w-14 cursor-pointer rounded-lg border border-outline-variant bg-transparent p-1"
                  />
                  <Input
                    value={subColor}
                    onChange={(e) => setSubColor(e.target.value)}
                    className="w-32 font-mono text-xs"
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubDialogOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "保存中…" : "保存"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* 删除科目确认 */}
      <AlertDialog open={!!deletingSub} onOpenChange={(o) => !o && setDeletingSub(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除科目「{deletingSub?.name}」？</AlertDialogTitle>
            <AlertDialogDescription>
              若科目仍被题库、试卷或考试引用，请使用「合并科目」功能归并后再删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                confirmDeleteSub();
              }}
            >
              {busy ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 合并科目弹窗 */}
      <Dialog open={mergeOpen} onOpenChange={setMergeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>合并同义科目</DialogTitle>
            <DialogDescription>
              请选择保留的目标主科目，其余所选科目的题库、试卷、考试及刷题统计将全部并入主科目，原科目随后删除。
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="mergeTarget">保留为主科目</Label>
              <Select
                id="mergeTarget"
                value={String(targetSubId)}
                onChange={(e) => setTargetSubId(Number(e.target.value))}
              >
                {selectedSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}（题库 {s.bankCount} / 试卷 {s.paperCount} / 考试 {s.examCount}）
                  </option>
                ))}
              </Select>
            </div>
            <div className="rounded-xl bg-surface-container-low p-3.5 text-sm">
              <p className="font-medium text-on-surface">
                将把 {mergeSources.map((s) => `「${s.name}」`).join("、")} 合并至「{mergeTarget?.name}」
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                预计迁移：题库 {impactBanks} 个 · 试卷 {impactPapers} 份 · 考试 {impactExams} 场
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMergeOpen(false)}>
              取消
            </Button>
            <Button type="button" disabled={busy} onClick={confirmMerge}>
              {busy ? "合并中…" : "确认合并"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
