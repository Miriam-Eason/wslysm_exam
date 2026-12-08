"use client";

import { useState } from "react";

/**
 * Latch to true on first activation so lazily-imported dialogs, drawers,
 * and overlays download 0 KB on initial page load while preserving exit
 * animations after first open.
 */
export function useLazyMount(active: boolean): boolean {
  const [mounted, setMounted] = useState(active);
  if (active && !mounted) {
    setMounted(true);
  }
  return mounted;
}
