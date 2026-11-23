"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export type SubjectOption = {
  id: number;
  name: string;
  color: string;
};

export function SubjectCombobox({
  subjects,
  valueName,
  selectedId,
  onChange,
  placeholder = "选择已有科目或直接输入新建",
}: {
  subjects: SubjectOption[];
  valueName: string;
  selectedId: number | null;
  onChange: (next: { subjectId: number | null; subjectName: string }) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const query = valueName.trim().toLowerCase();
  const matched = subjects.filter((s) =>
    !query ? true : s.name.toLowerCase().includes(query),
  );
  const exactMatch = subjects.find((s) => s.name.toLowerCase() === query);
  const activeOption =
    subjects.find((s) => s.id === selectedId) ??
    subjects.find((s) => s.name === valueName.trim());

  return (
    <div ref={rootRef} className="relative">
      <div className="relative flex items-center">
        {activeOption && (
          <span
            className="pointer-events-none absolute left-3 size-2.5 rounded-full"
            style={{ backgroundColor: activeOption.color }}
          />
        )}
        <input
          type="text"
          value={valueName}
          placeholder={placeholder}
          maxLength={60}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextName = e.target.value;
            const exact = subjects.find(
              (s) => s.name.toLowerCase() === nextName.trim().toLowerCase(),
            );
            onChange({ subjectId: exact?.id ?? null, subjectName: nextName });
            setOpen(true);
          }}
          className={cn(
            "flex h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest pr-9 text-sm text-on-surface outline-none transition placeholder:text-on-surface-variant/60 focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15",
            activeOption ? "pl-8" : "pl-3",
          )}
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="展开科目列表"
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 text-on-surface-variant hover:text-on-surface"
        >
          <ChevronDown className="size-4" />
        </button>
      </div>

      {open && (
        <div className="absolute z-50 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 shadow-lg">
          {matched.map((s) => {
            const selected = s.id === selectedId || s.name === valueName.trim();
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  onChange({ subjectId: s.id, subjectName: s.name });
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition",
                  selected ? "bg-primary-container text-primary" : "hover:bg-surface-container",
                )}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.name}
                </span>
                {selected && <Check className="size-4" />}
              </button>
            );
          })}

          {valueName.trim() && !exactMatch && (
            <button
              type="button"
              onClick={() => {
                onChange({ subjectId: null, subjectName: valueName.trim() });
                setOpen(false);
              }}
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-outline-variant/50 px-2.5 py-2 text-left text-sm font-medium text-primary hover:bg-primary-container/50"
            >
              <Plus className="size-4" />
              新建本系部科目「{valueName.trim()}」
            </button>
          )}

          {matched.length === 0 && !valueName.trim() && (
            <p className="px-2.5 py-2 text-xs text-on-surface-variant">
              暂无已有科目，可直接输入名称创建
            </p>
          )}
        </div>
      )}
    </div>
  );
}
