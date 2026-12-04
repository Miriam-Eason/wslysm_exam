"use client";

import { useRef, useState } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Input } from "@/components/arc/input/input";
import { DEFAULT_STUDENT_PASSWORD, STUDENT_NO_REGEX } from "@/lib/constants";
import type { ClassStudentItem } from "./types";
import styles from "./add-student-content.module.css";

type BusyMode = "idle" | "close" | "continue";

export function AddStudentContent({
  classId,
  onCancel,
  onAdded,
}: {
  classId: number;
  onCancel: () => void;
  onAdded: (result: {
    student: ClassStudentItem;
    created: boolean;
    keepOpen: boolean;
  }) => void;
}) {
  const [studentNo, setStudentNo] = useState("");
  const [name, setName] = useState("");
  const [studentNoError, setStudentNoError] = useState<string | undefined>(undefined);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busyMode, setBusyMode] = useState<BusyMode>("idle");

  const studentNoRef = useRef<HTMLInputElement>(null);

  function validate(): { studentNo: string; name: string } | null {
    const trimmedNo = studentNo.trim();
    const trimmedName = name.trim();
    let valid = true;

    if (!trimmedNo) {
      setStudentNoError("请输入学号");
      valid = false;
    } else if (!STUDENT_NO_REGEX.test(trimmedNo)) {
      setStudentNoError("学号须为 9-10 位数字");
      valid = false;
    } else {
      setStudentNoError(undefined);
    }

    if (!trimmedName) {
      setNameError("请输入学生姓名");
      valid = false;
    } else if (trimmedName.length > 30) {
      setNameError("姓名不能超过 30 个字");
      valid = false;
    } else {
      setNameError(undefined);
    }

    if (!valid) return null;
    return { studentNo: trimmedNo, name: trimmedName };
  }

  async function submitStudent(keepOpen: boolean) {
    if (busyMode !== "idle") return;
    setServerError(null);
    const payload = validate();
    if (!payload) return;

    setBusyMode(keepOpen ? "continue" : "close");
    try {
      const res = await fetch(`/api/classes/${classId}/students`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "添加学生失败，请稍后重试");
      }

      const data = json.data as { student: ClassStudentItem; created: boolean };
      if (keepOpen) {
        setStudentNo("");
        setName("");
        setStudentNoError(undefined);
        setNameError(undefined);
        setBusyMode("idle");
        onAdded({ student: data.student, created: data.created, keepOpen: true });
        window.requestAnimationFrame(() => {
          studentNoRef.current?.focus();
        });
      } else {
        onAdded({ student: data.student, created: data.created, keepOpen: false });
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "添加学生失败，请稍后重试");
      setBusyMode("idle");
    }
  }

  const busy = busyMode !== "idle";

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submitStudent(false);
      }}
    >
      {serverError && (
        <Alert tone="danger" title="无法添加学生" onDismiss={() => setServerError(null)}>
          {serverError}
        </Alert>
      )}

      <div className={styles.fields}>
        <Input
          ref={studentNoRef}
          label="学号"
          value={studentNo}
          inputMode="numeric"
          autoComplete="off"
          placeholder="请输入 9-10 位数字学号"
          maxLength={10}
          error={studentNoError}
          disabled={busy}
          autoFocus
          onChange={(e) => {
            setStudentNo(e.target.value);
            if (studentNoError) setStudentNoError(undefined);
            if (serverError) setServerError(null);
          }}
        />

        <Input
          label="姓名"
          value={name}
          autoComplete="off"
          placeholder="请输入学生姓名"
          maxLength={30}
          error={nameError}
          disabled={busy}
          onChange={(e) => {
            setName(e.target.value);
            if (nameError) setNameError(undefined);
            if (serverError) setServerError(null);
          }}
        />
      </div>

      <p className={styles.hint}>
        新账号默认密码为 {DEFAULT_STUDENT_PASSWORD}；若学号未分配班级且姓名一致将直接关联入班。
      </p>

      <div className={styles.footer}>
        <Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>
          取消
        </Button>
        <Button
          type="button"
          variant="secondary"
          loading={busyMode === "continue"}
          disabled={busy}
          onClick={() => void submitStudent(true)}
        >
          添加并继续
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={busyMode === "close"}
          disabled={busy}
        >
          添加学生
        </Button>
      </div>
    </form>
  );
}
