"use client";

import { useEffect, useRef } from "react";

/**
 * Debounced auto-save: invokes `save` after `delayMs` of no value changes.
 * Skips the initial value to avoid an unnecessary write on mount.
 */
export function useAutoSave<T>(
  value: T,
  save: (value: T) => void | Promise<void>,
  delayMs = 500,
): void {
  const initial = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initial.current) {
      initial.current = false;
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void save(value);
    }, delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
