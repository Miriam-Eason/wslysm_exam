"use client";

import "@/components/arc/foundation.css";
import type { PointerEvent, ReactNode } from "react";
import { useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { m } from "@/components/motion";
import { AppMotionProvider } from "@/components/motion/provider";
import styles from "./auth-stage.module.css";

const RING_RADII = [140, 220, 300, 380, 460] as const;

function AuthStageInner({
  surface = "light",
  maxWidth = "sm",
  children,
}: {
  surface?: "light" | "dark";
  maxWidth?: "sm" | "md";
  children: ReactNode;
}) {
  const reduced = useReducedMotion() ?? false;
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 120, damping: 24 });
  const y = useSpring(rawY, { stiffness: 120, damping: 24 });

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    rawX.set(nx * 24);
    rawY.set(ny * 24);
  }

  function handlePointerLeave() {
    rawX.set(0);
    rawY.set(0);
  }

  return (
    <main
      className={styles.stage}
      data-surface={surface}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className={styles.backdrop} aria-hidden="true">
        <m.svg
          className={styles.rings}
          style={reduced ? undefined : { x, y }}
          viewBox="0 0 960 960"
        >
          {RING_RADII.map((r) => (
            <circle key={r} cx={480} cy={480} r={r} />
          ))}
        </m.svg>
      </div>
      <div className={styles.content} data-width={maxWidth}>
        {children}
      </div>
    </main>
  );
}

export function AuthStage({
  surface = "light",
  maxWidth = "sm",
  children,
}: {
  surface?: "light" | "dark";
  maxWidth?: "sm" | "md";
  children: ReactNode;
}) {
  return (
    <AppMotionProvider>
      <AuthStageInner surface={surface} maxWidth={maxWidth}>
        {children}
      </AuthStageInner>
    </AppMotionProvider>
  );
}
