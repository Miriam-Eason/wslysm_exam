"use client";

import { useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useReducedMotion } from "motion/react";
import { ActionButton } from "@/components/arc/action-button/action-button";
import { Alert } from "@/components/arc/alert/alert";
import { Input } from "@/components/arc/input/input";
import { PasswordField } from "@/components/arc/password-field/password-field";
import type { Role } from "@/lib/validations/auth";
import styles from "./login-form.module.css";

type Props = {
  role: Role;
  identifierLabel: string;
  identifierPlaceholder: string;
  /** 登录成功后默认跳转的区域首页（同时用于校验 callbackUrl 防开放重定向） */
  homePath: string;
};

export function LoginForm({
  role,
  identifierLabel,
  identifierPlaceholder,
  homePath,
}: Props) {
  const reduced = useReducedMotion() ?? false;
  const [prevRole, setPrevRole] = useState(role);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const redirectTimerRef = useRef<number | null>(null);

  if (prevRole !== role) {
    setPrevRole(role);
    setIdentifierError(null);
    setPasswordInvalid(false);
    setError(null);
  }

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  async function handleSignIn() {
    if (submittingRef.current) return;

    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      setIdentifierError(`请输入${identifierLabel}`);
      setError(null);
      throw new Error("VALIDATION");
    }
    if (!password) {
      setIdentifierError(null);
      setPasswordInvalid(true);
      setError("请输入密码");
      throw new Error("VALIDATION");
    }

    setIdentifierError(null);
    setPasswordInvalid(false);
    setError(null);
    submittingRef.current = true;
    setSubmitting(true);

    try {
      const res = await signIn("credentials", {
        role,
        identifier: trimmedIdentifier,
        password,
        redirect: false,
      });
      if (!res || res.error) {
        setError("账号或密码错误，请核对后重试");
        submittingRef.current = false;
        setSubmitting(false);
        throw new Error("AUTH_FAILED");
      }

      // 安全回跳：仅接受本区域内的 callbackUrl（按路径段边界判定，与 proxy.ts 一致），
      // 否则回首页 —— 防止 /teacherX 这类越界路径与开放重定向
      const cb = new URLSearchParams(window.location.search).get("callbackUrl");
      const safe = cb && (cb === homePath || cb.startsWith(homePath + "/"));
      const target = safe ? cb : homePath;

      // 使用硬跳转而非 router.push + router.refresh：
      // router.push 可能命中 Router Cache 的旧 RSC payload；router.refresh 只刷新当前页(登录页)
      // 而非目标页，无法使目标路由的缓存失效，导致首次登录偶现数据为 0 的问题。
      redirectTimerRef.current = window.setTimeout(
        () => {
          window.location.href = target;
        },
        reduced ? 0 : 280,
      );
    } catch (err) {
      if (err instanceof Error && err.message === "AUTH_FAILED") {
        throw err;
      }
      setError("登录失败，请稍后重试");
      submittingRef.current = false;
      setSubmitting(false);
      throw new Error("NETWORK_ERROR");
    }
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => e.preventDefault()}
      className={styles.form}
    >
      <Input
        id="identifier"
        name="identifier"
        type="text"
        autoComplete="username"
        required
        label={identifierLabel}
        placeholder={identifierPlaceholder}
        value={identifier}
        error={identifierError ?? undefined}
        disabled={submitting}
        onChange={(e) => {
          setIdentifier(e.target.value);
          if (identifierError) setIdentifierError(null);
          if (error) setError(null);
        }}
      />

      <PasswordField
        id="password"
        name="password"
        autoComplete="current-password"
        required
        label="密码"
        placeholder="请输入密码"
        value={password}
        aria-invalid={passwordInvalid || undefined}
        disabled={submitting}
        messages={{ showPassword: "显示密码", hidePassword: "隐藏密码" }}
        onChange={(e) => {
          setPassword(e.target.value);
          if (passwordInvalid) setPasswordInvalid(false);
          if (error) setError(null);
        }}
      />

      {error && (
        <Alert tone="danger" title="无法登录" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <ActionButton
        type="submit"
        label="登录"
        pendingLabel="登录中"
        successLabel="登录成功"
        resetAfterMs={0}
        className={styles.submitButton}
        onAction={handleSignIn}
        onActionError={() => {}}
      />
    </form>
  );
}
