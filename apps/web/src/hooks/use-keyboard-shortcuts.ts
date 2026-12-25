"use client";

import { useEffect, useRef } from "react";

export interface ShortcutBinding {
  combo: string;
  handler: (event: KeyboardEvent) => void;
  preventDefault?: boolean;
}

function matches(event: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split("+").map((p) => p.trim());
  const want = {
    mod: parts.includes("mod") || parts.includes("ctrl") || parts.includes("cmd"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
    key: parts[parts.length - 1],
  };
  const isMod = event.metaKey || event.ctrlKey;
  if (want.mod !== isMod) return false;
  if (want.shift !== event.shiftKey) return false;
  if (want.alt !== event.altKey) return false;
  return event.key.toLowerCase() === want.key;
}

export function useKeyboardShortcuts(bindings: ShortcutBinding[]): void {
  const bindingsRef = useRef(bindings);
  // Refs can't be written during render (React rules) — keep it fresh in an
  // effect instead. It's only read from the keydown handler below, which
  // always fires after commit, so this can't observe a stale value.
  useEffect(() => {
    bindingsRef.current = bindings;
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          // A dialog owns its keys: Backspace on one of its buttons must not
          // delete the table or column selected behind it
          target.closest('[role="dialog"], [role="alertdialog"], [role="menu"]'))
      ) {
        return;
      }
      for (const b of bindingsRef.current) {
        if (matches(event, b.combo)) {
          if (b.preventDefault !== false) event.preventDefault();
          b.handler(event);
          return;
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}
