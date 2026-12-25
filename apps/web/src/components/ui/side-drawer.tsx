"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Drawer over the right edge of its positioned parent. The content stays
 * mounted while closed so a half-filled form survives, but it is `inert`:
 * out of the tab order and hidden from screen readers.
 */
export function SideDrawer({ title, open, onClose, children }: Props): React.ReactElement {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => returnFocusRef.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      <div
        className={cn(
          "absolute inset-0 z-20 bg-background/60 transition-opacity duration-200",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-labelledby={titleId}
        tabIndex={-1}
        inert={!open}
        onKeyDown={(e) => {
          // Skip Escapes already used by a select or dialog inside the drawer
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.stopPropagation();
            onClose();
          }
        }}
        className={cn(
          "absolute inset-y-0 right-0 z-30 flex w-full max-w-[440px] flex-col border-l border-border bg-panel shadow-2xl outline-none transition-transform duration-250 ease-out-strong",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-border pr-2 pl-5">
          <h2 id={titleId} className="text-sm font-semibold">{title}</h2>
          <Button size="icon" variant="ghost" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}>
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      </div>
    </>
  );
}
