"use client";

import { useId, useRef } from "react";
import { cn } from "@/lib/utils";

interface Props {
  /** Read by screen readers, e.g. "SQL query". */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** Ctrl/⌘ + Enter. */
  onRun: () => void;
  placeholder?: string;
  className?: string;
}

/**
 * Plain text editor with line numbers. Tab indents; Escape then Tab moves on,
 * so keyboard users can always leave.
 */
export function CodeEditor({ label, value, onValueChange, onRun, placeholder = "", className }: Props): React.ReactElement {
  const hintId = useId();
  const gutterRef = useRef<HTMLDivElement>(null);
  const leavingRef = useRef(false);
  const lineCount = (value || placeholder).split("\n").length;

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onRun();
      return;
    }
    if (e.key === "Tab" && !e.shiftKey && !leavingRef.current) {
      e.preventDefault();
      const el = e.currentTarget;
      const caret = el.selectionStart + 2;
      onValueChange(`${value.slice(0, el.selectionStart)}  ${value.slice(el.selectionEnd)}`);
      requestAnimationFrame(() => el.setSelectionRange(caret, caret));
      return;
    }
    leavingRef.current = e.key === "Escape";
  };

  return (
    <div className={cn("flex min-h-0 overflow-hidden bg-background font-mono text-[13px] leading-5", className)}>
      <div className="shrink-0 overflow-hidden border-r border-border text-muted-foreground select-none" aria-hidden="true">
        <div ref={gutterRef} className="min-w-10 px-2.5 py-3 text-right tabular-nums">
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
      </div>
      <p id={hintId} className="sr-only">Tab indents. Press Escape, then Tab, to leave the editor.</p>
      <textarea
        aria-label={label}
        aria-describedby={hintId}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => { leavingRef.current = false; }}
        onScroll={(e) => {
          if (gutterRef.current) gutterRef.current.style.transform = `translateY(${-e.currentTarget.scrollTop}px)`;
        }}
        placeholder={placeholder}
        // Unwrapped, so each line stays level with its number
        wrap="off"
        spellCheck={false}
        autoCapitalize="none"
        autoComplete="off"
        className="min-w-0 flex-1 resize-none overflow-auto bg-transparent p-3 leading-5 caret-brand -outline-offset-2! placeholder:text-muted-foreground"
      />
    </div>
  );
}
