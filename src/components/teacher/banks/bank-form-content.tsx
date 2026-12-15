"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Info, Plus } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { Switch } from "@/components/arc/switch/switch";
import { Textarea } from "@/components/arc/textarea/textarea";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import type { BankSummary, SubjectOption } from "./types";
import styles from "./bank-form-content.module.css";

function FieldLabelWithTooltip({
  label,
  tip,
  labelId,
}: {
  label: string;
  tip: string;
  labelId?: string;
}) {
  return (
    <div className={styles.labelRow}>
      <span id={labelId} className={styles.fieldLabel}>
        {label}
      </span>
      <Tooltip content={tip} side="top">
        <button
          type="button"
          className={styles.helpIconBtn}
          aria-label={`${label}说明`}
        >
          <Info size={16} strokeWidth={1.75} aria-hidden={true} />
        </button>
      </Tooltip>
    </div>
  );
}

export type BankFormContentProps = {
  editing: BankSummary | null;
  subjects: SubjectOption[];
  defaultSubjectId?: number | null;
  onCancel: () => void;
  onSaved: (message: string) => Promise<void> | void;
};

export function BankFormContent({
  editing,
  subjects,
  defaultSubjectId,
  onCancel,
  onSaved,
}: BankFormContentProps) {
  const practiceLabelId = useId();
  const baseOwnSubjects = subjects.filter((s) => s.isOwnDepartment !== false);
  const selectableSubjects =
    editing?.subjectId &&
    editing.canChangeSubject &&
    !baseOwnSubjects.some((s) => s.id === editing.subjectId)
      ? [
          ...baseOwnSubjects,
          {
            id: editing.subjectId,
            name: editing.subject ?? "",
            rawName: editing.subject ?? "",
            color: editing.subjectColor ?? "#007aff",
            isOwnDepartment: true,
          },
        ]
      : baseOwnSubjects;
  const subjectLocked = Boolean(editing && !editing.canChangeSubject);

  const initialSubject = editing
    ? selectableSubjects.find((s) => s.id === editing.subjectId) ?? null
    : defaultSubjectId
      ? selectableSubjects.find((s) => s.id === defaultSubjectId) ?? null
      : null;

  const [name, setName] = useState(editing?.name ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [subjectId, setSubjectId] = useState<number | null>(
    editing ? editing.subjectId : initialSubject?.id ?? null,
  );
  const [subjectName, setSubjectName] = useState(
    editing ? editing.subject ?? "" : initialSubject?.name ?? "",
  );
  const [allowSelfPractice, setAllowSelfPractice] = useState(
    editing?.allowSelfPractice ?? false,
  );
  const [subjectMenuOpen, setSubjectMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subjectWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (subjectWrapRef.current && !subjectWrapRef.current.contains(e.target as Node)) {
        setSubjectMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const query = subjectName.trim().toLowerCase();
  const matchedSubjects = selectableSubjects.filter((s) =>
    !query ? true : s.name.toLowerCase().includes(query),
  );
  const exactMatch = selectableSubjects.find((s) => s.name.toLowerCase() === query);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("请输入题库名称");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const url = editing ? `/api/banks/${editing.id}` : "/api/banks";
      const payload: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim() || null,
        allowSelfPractice,
      };
      if (!subjectLocked) {
        payload.subjectId = subjectId;
        payload.subject = subjectName.trim() || null;
      }

      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "保存失败");
      }
      await onSaved(editing ? "题库信息已更新" : "已新建题库");
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
      {error && (
        <Alert tone="danger" title="无法保存题库" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Input
        label="题库名称"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="输入题库名称"
        required
        maxLength={80}
        disabled={busy}
      />

      <div ref={subjectWrapRef} className={styles.subjectField}>
        <FieldLabelWithTooltip
          label="所属科目"
          tip={
            subjectLocked
              ? "外系部管理者不可修改原系部归属科目。"
              : "按科目归类题库并关联课程章节；输入新名称将自动创建本系部科目。"
          }
        />
        <div className="arcSrLabelField">
          <Input
            label="所属科目"
            value={subjectName}
            placeholder={subjectLocked ? "未归类" : "选择已有科目或输入新建"}
            maxLength={60}
            disabled={busy || subjectLocked}
            onFocus={() => {
              if (!subjectLocked) setSubjectMenuOpen(true);
            }}
            onChange={(e) => {
              const nextName = e.target.value;
              const exact = selectableSubjects.find(
                (s) => s.name.toLowerCase() === nextName.trim().toLowerCase(),
              );
              setSubjectId(exact?.id ?? null);
              setSubjectName(nextName);
              setSubjectMenuOpen(true);
            }}
          />
        </div>

        {subjectMenuOpen && !subjectLocked && (
          <div className={styles.subjectMenu} role="listbox" aria-label="科目列表">
            {matchedSubjects.map((s) => {
              const selected = s.id === subjectId || s.name === subjectName.trim();
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-selected={selected ? "true" : undefined}
                  className={styles.subjectOption}
                  onClick={() => {
                    setSubjectId(s.id);
                    setSubjectName(s.name);
                    setSubjectMenuOpen(false);
                  }}
                >
                  <span className={styles.subjectOptionLabel}>
                    <span
                      className={styles.subjectDot}
                      style={{ backgroundColor: s.color }}
                      aria-hidden="true"
                    />
                    <span>{s.name}</span>
                  </span>
                  {selected && <Check size={16} strokeWidth={1.75} aria-hidden={true} />}
                </button>
              );
            })}

            {subjectName.trim() && !exactMatch && (
              <button
                type="button"
                className={`${styles.subjectOption} ${styles.createSubjectOption}`}
                onClick={() => {
                  setSubjectId(null);
                  setSubjectName(subjectName.trim());
                  setSubjectMenuOpen(false);
                }}
              >
                <span className={styles.subjectOptionLabel}>
                  <Plus size={16} strokeWidth={1.75} aria-hidden={true} />
                  <span>新建科目「{subjectName.trim()}」</span>
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <Textarea
        label="备注（可选）"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="补充说明适用年级或用途"
        rows={2}
        maxLength={500}
        disabled={busy}
      />

      <div className={styles.settingsGroup}>
        <div className={styles.settingRow}>
          <FieldLabelWithTooltip
            labelId={practiceLabelId}
            label="开放学生自主刷题"
            tip="开启后，学生在自主刷题入口可按课程章节练习该题库题目。"
          />
          <Switch
            aria-labelledby={practiceLabelId}
            checked={allowSelfPractice}
            disabled={busy}
            onCheckedChange={setAllowSelfPractice}
          />
        </div>
      </div>

      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          取消
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {editing ? "保存更改" : "创建题库"}
        </Button>
      </div>
    </form>
  );
}
