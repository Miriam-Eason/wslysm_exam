"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Info, Plus } from "lucide-react";
import { Input } from "@/components/arc/input/input";
import { Tooltip } from "@/components/arc/tooltip/tooltip";
import type { SubjectOption } from "@/components/teacher/banks/types";
import styles from "./subject-combobox-field.module.css";

export function FieldLabelWithTooltip({ label, tip }: { label: string; tip: string }) {
  return (
    <div className={styles.labelRow}>
      <span className={styles.fieldLabel}>{label}</span>
      <Tooltip content={tip} side="top">
        <button type="button" className={styles.helpIconBtn} aria-label={`${label}说明`}>
          <Info size={16} strokeWidth={1.75} aria-hidden={true} />
        </button>
      </Tooltip>
    </div>
  );
}

export function SubjectComboboxField({
  label = "所属科目",
  tip = "输入关键词选择常用科目，或直接输入新名称自动创建归类。",
  subjects,
  subjectId,
  subjectName,
  onChange,
  disabled = false,
  placeholder = "选择或输入科目名称",
}: {
  label?: string;
  tip?: string;
  subjects: SubjectOption[];
  subjectId: number | null;
  subjectName: string;
  onChange: (next: { subjectId: number | null; subjectName: string }) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const subjectQuery = subjectName.trim().toLowerCase();
  const matchedSubjects = subjects.filter((s) => {
    if (!subjectQuery) return true;
    const raw = (s.rawName ?? s.name).toLowerCase();
    return s.name.toLowerCase().includes(subjectQuery) || raw.includes(subjectQuery);
  });
  const exactSubjectMatch = subjects.some(
    (s) =>
      s.name.toLowerCase() === subjectQuery ||
      (s.rawName ?? s.name).toLowerCase() === subjectQuery,
  );

  return (
    <div className={styles.fieldBlock} ref={wrapRef}>
      <FieldLabelWithTooltip label={label} tip={tip} />
      <div className={`${styles.subjectField} arcSrLabelField`}>
        <Input
          label={label}
          value={subjectName}
          onFocus={() => setMenuOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            const q = val.trim().toLowerCase();
            const exactDisplay = subjects.find((s) => s.name.toLowerCase() === q);
            if (exactDisplay) {
              onChange({ subjectId: exactDisplay.id, subjectName: val });
            } else {
              const rawMatches = subjects.filter(
                (s) => (s.rawName ?? s.name).toLowerCase() === q,
              );
              onChange({
                subjectId: rawMatches.length === 1 ? rawMatches[0].id : null,
                subjectName: val,
              });
            }
            setMenuOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setMenuOpen(false);
          }}
          placeholder={placeholder}
          disabled={disabled}
        />

        {menuOpen &&
          (matchedSubjects.length > 0 || (subjectQuery && !exactSubjectMatch)) && (
            <div className={styles.subjectMenu} role="listbox" aria-label={`可选${label}`}>
              {matchedSubjects.map((s) => {
                const selected = subjectId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-selected={selected ? "true" : undefined}
                    className={styles.subjectOption}
                    onClick={() => {
                      onChange({ subjectId: s.id, subjectName: s.name });
                      setMenuOpen(false);
                    }}
                  >
                    <span className={styles.subjectOptionLabel}>
                      <span
                        className={styles.dot6}
                        style={{ backgroundColor: s.color }}
                        aria-hidden="true"
                      />
                      <span>{s.name}</span>
                    </span>
                    {selected && <Check size={14} strokeWidth={1.75} aria-hidden={true} />}
                  </button>
                );
              })}

              {subjectQuery && !exactSubjectMatch && (
                <button
                  type="button"
                  className={`${styles.subjectOption} ${styles.createSubjectOption}`}
                  onClick={() => {
                    onChange({ subjectId: null, subjectName: subjectName.trim() });
                    setMenuOpen(false);
                  }}
                >
                  <span className={styles.subjectOptionLabel}>
                    <Plus size={14} strokeWidth={1.75} aria-hidden={true} />
                    <span>新建科目「{subjectName.trim()}」</span>
                  </span>
                </button>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
