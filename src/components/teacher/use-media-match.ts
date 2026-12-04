"use client";

import { useSyncExternalStore } from "react";

function subscribeMedia(query: string, callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(query);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

export function useMediaMatch(query: string, serverDefault: boolean) {
  return useSyncExternalStore(
    (cb) => subscribeMedia(query, cb),
    () => (typeof window === "undefined" ? serverDefault : window.matchMedia(query).matches),
    () => serverDefault,
  );
}
