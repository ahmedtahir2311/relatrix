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

const MOD = "Ctrl/⌘";

const GROUPS: Array<{ scope: string; shortcuts: Array<{ keys: string[]; desc: string }> }> = [
  {
    scope: "Everywhere",
    shortcuts: [
      { keys: [MOD, "."], desc: "Collapse or expand the sidebar" },
      { keys: ["?"], desc: "Show this list" },
    ],
  },
  { scope: "Schemas", shortcuts: [{ keys: ["N"], desc: "New schema" }] },
  {
    scope: "Schema editor",
    shortcuts: [
      { keys: ["T"], desc: "Add a table at the pointer" },
      { keys: [MOD, "D"], desc: "Duplicate the selected table" },
      { keys: ["Delete"], desc: "Delete the selection" },
      { keys: ["Esc"], desc: "Clear the selection" },
      { keys: [MOD, "Z"], desc: "Undo" },
      { keys: [MOD, "Shift", "Z"], desc: "Redo" },
      { keys: [MOD, "Enter"], desc: "Open or close Generate" },
    ],
  },
  { scope: "SQL", shortcuts: [{ keys: [MOD, "Enter"], desc: "Run the query" }] },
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
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription className="sr-only">
            Available keyboard shortcuts grouped by scope.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          {GROUPS.map((group) => (
            <section key={group.scope}>
              <h3 className="mb-1 text-xs font-medium text-muted-foreground">{group.scope}</h3>
              <dl className="divide-y divide-border/60">
                {group.shortcuts.map((s) => (
                  <div key={s.desc} className="flex items-center justify-between gap-4 py-2">
                    <dt className="text-[13px]">{s.desc}</dt>
                    <dd className="flex shrink-0 gap-1">
                      {s.keys.map((key) => (
                        <kbd key={key} className="min-w-6 rounded border border-border bg-panel-2 px-1.5 py-0.5 text-center font-sans text-xs text-muted-foreground">
                          {key}
                        </kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
