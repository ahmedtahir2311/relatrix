"use client";

import { useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUiStore } from "@/stores/ui.store";

const SHORTCUTS: Array<{ keys: string; desc: string; scope: string }> = [
  { keys: "Cmd / Ctrl + N", desc: "Create new schema", scope: "Dashboard" },
  { keys: "Cmd / Ctrl + S", desc: "Force save pending edits", scope: "Schema editor" },
  { keys: "Cmd / Ctrl + Z", desc: "Undo last change", scope: "Schema editor" },
  { keys: "Cmd / Ctrl + Shift + Z", desc: "Redo", scope: "Schema editor" },
  { keys: "Cmd / Ctrl + D", desc: "Duplicate selected table", scope: "Schema editor" },
  { keys: "Delete / Backspace", desc: "Delete selected entity", scope: "Schema editor" },
  { keys: "Escape", desc: "Clear selection / close modal", scope: "Schema editor" },
  { keys: "Cmd / Ctrl + Enter", desc: "Open Generate tab", scope: "Schema editor" },
  { keys: "Cmd / Ctrl + .", desc: "Toggle sidebar", scope: "Global" },
  { keys: "?", desc: "Show this help dialog", scope: "Global" },
];

export function KeyboardShortcutsDialog(): React.ReactElement {
  const open = useUiStore((s) => s.shortcutsDialogOpen);
  const setOpen = useUiStore((s) => s.setShortcutsDialog);
  const toggle = useUiStore((s) => s.toggleShortcutsDialog);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription className="sr-only">
            Available keyboard shortcuts grouped by scope.
          </DialogDescription>
        </DialogHeader>
        <div className="divide-y divide-border/60">
          {SHORTCUTS.map((s) => (
            <div key={s.keys} className="flex items-center justify-between py-2">
              <div>
                <div className="text-xs">{s.desc}</div>
                <div className="text-[10px] text-muted-foreground">{s.scope}</div>
              </div>
              <kbd className="rounded-md border border-border bg-panel-2 px-2 py-0.5 font-mono text-[10px]">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
