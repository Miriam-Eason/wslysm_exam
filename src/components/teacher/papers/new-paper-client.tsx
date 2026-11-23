"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Globe, Lock, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { SubjectCombobox, type SubjectOption } from "@/components/teacher/subject-combobox";
import {
  CrossBankComposer,
  type ComposerBankOption,
  type ComposedOutput,
} from "@/components/teacher/papers/cross-bank-composer";
import { cn } from "@/lib/utils";

export function NewPaperClient({
  banks,
  subjects,
}: {
  banks: ComposerBankOption[];
  subjects: SubjectOption[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [visibility, setVisibility] = useState<"DEPARTMENT" | "PRIVATE">("DEPARTMENT");
  const [composed, setComposed] = useState<ComposedOutput>({
    bankIds: [],
    mode: "QUICK",
    blueprint: null,
    items: [],
    totalScore: 0,
  });
  const [busy, setBusy] = useState(false);

  async function submitPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("请输入试卷名称");
      return;
    }
    if (composed.items.length === 0) {
      toast.error("请先从题库抽题预览至少 1 道题目");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/papers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          subjectId,
          subjectName: subjectName.trim() || null,
          visibility,
          questions: composed.items.map((it) => ({
            questionId: it.questionId,
            score: it.score,
          })),
          blueprint: composed.blueprint,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error?.message ?? "保存失败");
      toast.success("标准试卷已创建");
      router.push(`/teacher/papers/${json.data.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submitPaper} className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/teacher/papers"
            className="mb-2 inline-flex items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            返回试卷列表
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">新建标准试卷</h1>
        </div>
        <Button type="submit" disabled={busy || composed.items.length === 0}>
          <Save className="size-4" />
          {busy ? "保存中…" : `保存试卷（${composed.items.length} 题 / ${composed.totalScore} 分）`}
        </Button>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="paperName">试卷名称</Label>
            <Input
              id="paperName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="如：2026秋季中式烹调期中标准卷A"
              required
              maxLength={100}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>所属科目</Label>
            <SubjectCombobox
              subjects={subjects}
              valueName={subjectName}
              selectedId={subjectId}
              onChange={(next) => {
                setSubjectId(next.subjectId);
                setSubjectName(next.subjectName);
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="paperDesc">试卷说明（可选）</Label>
            <Textarea
              id="paperDesc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={500}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>系部共享可见性</Label>
            <button
              type="button"
              onClick={() =>
                setVisibility((v) => (v === "DEPARTMENT" ? "PRIVATE" : "DEPARTMENT"))
              }
              className={cn(
                "flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition",
                visibility === "DEPARTMENT"
                  ? "border-primary bg-primary-container/50 text-primary"
                  : "border-outline-variant text-on-surface",
              )}
            >
              {visibility === "DEPARTMENT" ? (
                <Globe className="size-4" />
              ) : (
                <Lock className="size-4" />
              )}
              {visibility === "DEPARTMENT" ? "本系部共享（同系教师只读可用）" : "仅自己私有"}
            </button>
          </div>
        </div>
      </Card>

      <CrossBankComposer banks={banks} subjects={subjects} onChange={setComposed} />
    </form>
  );
}
