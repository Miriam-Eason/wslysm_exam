"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Eye, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { QUESTION_TYPE_LABELS, type QType } from "@/lib/question";

export type BrowseTab = "classes" | "banks" | "papers" | "exams";

type FilterOption = { id: number; name: string; departmentId?: number };

const TABS: { key: BrowseTab; label: string }[] = [
  { key: "classes", label: "班级" },
  { key: "banks", label: "题库" },
  { key: "papers", label: "试卷" },
  { key: "exams", label: "考试与练习" },
];

type DetailData = Record<string, unknown> & { type: BrowseTab; id: number; name: string };

export function BrowseClient({
  initialTab,
  departments,
  subjects,
}: {
  initialTab: BrowseTab;
  departments: FilterOption[];
  subjects: FilterOption[];
}) {
  const [tab, setTab] = useState<BrowseTab>(initialTab);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Record<string, unknown>[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<DetailData | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const sp = new URLSearchParams({ tab, page: String(page), pageSize: "20" });
        if (debouncedQ) sp.set("q", debouncedQ);
        if (departmentId) sp.set("departmentId", departmentId);
        if (subjectId && tab !== "classes") sp.set("subjectId", subjectId);

        const res = await fetch(`/api/admin/browse?${sp.toString()}`);
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "加载失败");
        if (!active) return;
        setItems(json.data.items);
        setTotal(json.data.total);
        setTotalPages(json.data.totalPages);
      } catch (err) {
        if (active) toast.error(err instanceof Error ? err.message : "加载失败");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [tab, debouncedQ, departmentId, subjectId, page]);

  async function openDetail(id: number) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await fetch(`/api/admin/browse?detailType=${tab}&detailId=${id}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "加载详情失败");
      setDetail(json.data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载详情失败");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  const visibleSubjects = departmentId
    ? subjects.filter((s) => String(s.departmentId) === departmentId)
    : subjects;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setPage(1);
                if (t.key === "classes") setSubjectId("");
              }}
              className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                tab === t.key
                  ? "bg-primary-container text-primary"
                  : "text-on-surface-variant hover:bg-surface-container"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant/60" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索名称 / 创建人 / 科目"
              className="pl-9"
            />
          </div>

          <Select
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setSubjectId("");
              setPage(1);
            }}
            className="w-40"
          >
            <option value="">全部系部</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>

          {tab !== "classes" && (
            <Select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setPage(1);
              }}
              className="w-40"
            >
              <option value="">全部科目</option>
              {visibleSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {tab === "classes" && (
                <>
                  <TableHead>ID</TableHead>
                  <TableHead>班级名称</TableHead>
                  <TableHead>系部</TableHead>
                  <TableHead>创建教师</TableHead>
                  <TableHead>学生 / 授课教师</TableHead>
                  <TableHead className="w-20 text-right">详情</TableHead>
                </>
              )}
              {tab === "banks" && (
                <>
                  <TableHead>ID</TableHead>
                  <TableHead>题库名称</TableHead>
                  <TableHead>系部 / 科目</TableHead>
                  <TableHead>创建教师</TableHead>
                  <TableHead>共享与刷题</TableHead>
                  <TableHead>题数</TableHead>
                  <TableHead className="w-20 text-right">详情</TableHead>
                </>
              )}
              {tab === "papers" && (
                <>
                  <TableHead>ID</TableHead>
                  <TableHead>试卷名称</TableHead>
                  <TableHead>系部 / 科目</TableHead>
                  <TableHead>创建教师</TableHead>
                  <TableHead>可见性</TableHead>
                  <TableHead>题数 / 考试数</TableHead>
                  <TableHead className="w-20 text-right">详情</TableHead>
                </>
              )}
              {tab === "exams" && (
                <>
                  <TableHead>ID</TableHead>
                  <TableHead>名称</TableHead>
                  <TableHead>类型 / 科目</TableHead>
                  <TableHead>创建教师</TableHead>
                  <TableHead>班级 / 作答</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="w-20 text-right">详情</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-on-surface-variant">
                  加载中…
                </TableCell>
              </TableRow>
            ) : items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-on-surface-variant">
                  暂无匹配数据
                </TableCell>
              </TableRow>
            ) : (
              items.map((row) => {
                const id = Number(row.id);
                return (
                  <TableRow key={id} className="cursor-pointer" onClick={() => openDetail(id)}>
                    <TableCell className="tabular-nums text-on-surface-variant">{id}</TableCell>
                    <TableCell className="font-medium">{String(row.name)}</TableCell>

                    {tab === "classes" && (
                      <>
                        <TableCell className="text-on-surface-variant">
                          {String(row.departmentName ?? "—")}
                        </TableCell>
                        <TableCell className="text-on-surface-variant">
                          {String(row.creatorName ?? "—")}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {String(row.studentCount)} / {String(row.teacherCount)}
                        </TableCell>
                      </>
                    )}

                    {tab === "banks" && (
                      <>
                        <TableCell className="text-on-surface-variant">
                          {String(row.departmentName ?? "—")} · {String(row.subjectName ?? "未归类")}
                        </TableCell>
                        <TableCell className="text-on-surface-variant">
                          {String(row.ownerName ?? "—")}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {(() => {
                              const depts = (row.departmentShareNames as string[]) ?? [];
                              const members = Number(row.memberCount ?? 0);
                              const isShared = depts.length > 0 || members > 0;
                              const parts = [
                                ...(depts.length > 0 ? [`${depts.length} 系部`] : []),
                                ...(members > 0 ? [`${members} 成员`] : []),
                              ];
                              return (
                                <Badge variant={isShared ? "primary" : "neutral"}>
                                  {isShared ? parts.join(" · ") : "私有"}
                                </Badge>
                              );
                            })()}
                            {Boolean(row.allowSelfPractice) && (
                              <Badge variant="success">开放刷题</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">{String(row.questionCount)}</TableCell>
                      </>
                    )}

                    {tab === "papers" && (
                      <>
                        <TableCell className="text-on-surface-variant">
                          {String(row.departmentName ?? "—")} · {String(row.subjectName ?? "未归类")}
                        </TableCell>
                        <TableCell className="text-on-surface-variant">
                          {String(row.ownerName ?? "—")}
                        </TableCell>
                        <TableCell>
                          {(() => {
                            const depts = (row.departmentShareNames as string[]) ?? [];
                            const members = Number(row.memberCount ?? 0);
                            const isShared = depts.length > 0 || members > 0;
                            const parts = [
                              ...(depts.length > 0 ? [`${depts.length} 系部`] : []),
                              ...(members > 0 ? [`${members} 成员`] : []),
                            ];
                            return (
                              <Badge variant={isShared ? "primary" : "neutral"}>
                                {isShared ? parts.join(" · ") : "私有"}
                              </Badge>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {String(row.questionCount)} / {String(row.examCount)}
                        </TableCell>
                      </>
                    )}

                    {tab === "exams" && (
                      <>
                        <TableCell className="text-on-surface-variant">
                          {row.type === "EXAM" ? "考试" : "练习"} ·{" "}
                          {String(row.subjectName ?? "未归类")}
                        </TableCell>
                        <TableCell className="text-on-surface-variant">
                          {String(row.ownerName ?? "—")}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {String(row.classCount)} / {String(row.attemptCount)}
                        </TableCell>
                        <TableCell>
                          {row.deletedAt ? (
                            <Badge variant="danger">已下架</Badge>
                          ) : (
                            <Badge variant="success">正常</Badge>
                          )}
                        </TableCell>
                      </>
                    )}

                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(id);
                        }}
                        aria-label="查看只读详情"
                      >
                        <Eye className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-on-surface-variant">
          第 {page} / {totalPages} 页 · 共 {total} 条
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="size-4" />
            上一页
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            下一页
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{detail ? detail.name : "只读详情"}</DialogTitle>
            <DialogDescription>全校数据只读审计视图</DialogDescription>
          </DialogHeader>
          {detailLoading ? (
            <p className="py-8 text-center text-sm text-on-surface-variant">加载中…</p>
          ) : detail ? (
            <div className="flex flex-col gap-4 text-sm">
              {detail.type === "classes" && (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-container-low p-3.5">
                    <div>创建教师：{String(detail.creatorName ?? "—")}</div>
                    <div>所属系部：{String(detail.departmentName ?? "—")}</div>
                    <div>在籍学生：{String(detail.studentCount)} 人</div>
                    <div>关联考试：{String(detail.examCount)} 场</div>
                  </div>
                  <div>
                    <p className="mb-1.5 font-medium">授课教师团队</p>
                    <p className="text-on-surface-variant">
                      {((detail.teachers as string[]) ?? []).join("、") || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1.5 font-medium">学生名单预览（前 30 名）</p>
                    <div className="flex flex-wrap gap-1.5">
                      {((detail.sampleStudents as { id: number; studentNo: string; name: string }[]) ?? []).map(
                        (s) => (
                          <Badge key={s.id} variant="neutral">
                            {s.name} ({s.studentNo})
                          </Badge>
                        ),
                      )}
                    </div>
                  </div>
                </>
              )}

              {detail.type === "banks" && (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-container-low p-3.5">
                    <div>创建教师：{String(detail.ownerName ?? "—")}</div>
                    <div>所属系部：{String(detail.departmentName ?? "—")}</div>
                    <div>所属科目：{String(detail.subjectName ?? "未归类")}</div>
                    <div>题目总数：{String(detail.questionCount)} 题（被收藏 {String(detail.savedCount)} 次）</div>
                  </div>
                  <div>
                    <p className="mb-2 font-medium">题目抽样预览（前 15 题）</p>
                    <div className="flex flex-col gap-2">
                      {(
                        (detail.sampleQuestions as {
                          id: number;
                          type: QType;
                          stem: string;
                          unit: string | null;
                        }[]) ?? []
                      ).map((q, idx) => (
                        <div key={q.id} className="rounded-xl border border-outline-variant/60 p-3">
                          <span className="mr-2 text-xs font-semibold text-primary">
                            {idx + 1}. [{QUESTION_TYPE_LABELS[q.type] ?? q.type}]
                          </span>
                          <span>{q.stem}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {(detail.type === "papers" || detail.type === "exams") && (
                <>
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-container-low p-3.5">
                    <div>创建教师：{String(detail.ownerName ?? "—")}</div>
                    <div>所属科目：{String(detail.subjectName ?? "未归类")}</div>
                    <div>题目数量：{String(detail.questionCount)} 题</div>
                    <div>
                      {detail.type === "papers"
                        ? `关联考试：${String(detail.examCount)} 场`
                        : `累计作答：${String(detail.attemptCount)} 人次`}
                    </div>
                  </div>
                  {detail.type === "exams" && (
                    <p className="text-on-surface-variant">
                      参与班级：{((detail.classes as string[]) ?? []).join("、") || "—"}
                    </p>
                  )}
                  <div>
                    <p className="mb-2 font-medium">题目列表预览（前 25 题）</p>
                    <div className="flex flex-col gap-2">
                      {(
                        (detail.questions as {
                          id: number;
                          order: number;
                          score: number;
                          type: QType;
                          stem: string;
                          sourceBankName: string | null;
                        }[]) ?? []
                      ).map((q) => (
                        <div key={q.id} className="rounded-xl border border-outline-variant/60 p-3">
                          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                            <span className="font-semibold text-primary">
                              第 {q.order} 题 · {QUESTION_TYPE_LABELS[q.type] ?? q.type}
                            </span>
                            <span>{q.score} 分</span>
                            {q.sourceBankName && <span>来源：{q.sourceBankName}</span>}
                          </div>
                          <p>{q.stem}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
