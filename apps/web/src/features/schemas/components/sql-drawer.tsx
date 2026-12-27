"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  TriangleAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/ui/code-editor";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { useReplaceSchema } from "../hooks/use-schemas";
import { applyDdl, type DdlLine } from "../lib/apply-ddl";
import { cn } from "@/lib/utils";
import type { Schema } from "@relatrix/contracts";

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  onClose: () => void;
  schema: Schema;
}

const PLACEHOLDER = `-- Edits this schema. No database needed.
-- Ctrl/⌘ + Enter runs it.

CREATE TABLE products (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(255) NOT NULL,
  price      DECIMAL(10,2) NOT NULL,
  created_at TIMESTAMP   NOT NULL DEFAULT NOW()
);

ALTER TABLE products ADD COLUMN stock INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products DROP COLUMN stock;
ALTER TABLE products RENAME TO items;
DROP TABLE items;`;

export function SqlDrawer({ open, onClose, schema }: Props): React.ReactElement {
  const [sql, setSql] = useState("");
  const [log, setLog] = useState<DdlLine[]>([]);
  const replace = useReplaceSchema(schema.id);
  const running = replace.isPending;

  const run = async (): Promise<void> => {
    const { schema: next, lines, changed } = applyDdl(schema, sql);
    if (!changed) {
      setLog(lines.length > 0 ? lines : [{ type: "error", message: "There is no SQL to run here, only comments." }]);
      return;
    }
    setLog([]);
    try {
      // All of it in one save, so one undo takes it back
      await replace.mutateAsync(next);
      setLog(lines);
    } catch (err) {
      setLog([{ type: "error", message: `Nothing was changed: ${(err as Error).message}` }]);
    }
  };

  const incomplete = log.some((l) => l.type === "error" || l.type === "left_out");
  const hasOk = log.some((l) => l.type === "ok");

  return (
    <section
      aria-label="Edit the schema with SQL"
      inert={!open}
      onKeyDown={(e) => {
        // In the editor, Escape lets Tab move on instead
        if (e.key === "Escape" && !(e.target instanceof HTMLTextAreaElement)) {
          e.stopPropagation();
          onClose();
        }
      }}
      className={cn(
        "absolute inset-x-0 bottom-0 z-30 flex h-[60%] flex-col border-t border-border bg-panel shadow-2xl transition-transform duration-250 ease-out-strong lg:h-1/2",
        open ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border pr-2 pl-4">
        <h2 className="text-[13px] font-medium">SQL</h2>
        <p className="hidden text-xs text-muted-foreground md:block">Changes this schema, not a database.</p>
        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="ghost"
            onClick={() => { setSql(""); setLog([]); }}
            disabled={running || (!sql && log.length === 0)}
          >
            Clear
          </Button>
          <Button onClick={() => void run()} disabled={!sql.trim() || running} title="Ctrl/⌘ + Enter">
            {running ? "Running…" : "Run"}
          </Button>
          <TooltipIconButton icon={<X />} label="Close SQL" side="left" onClick={onClose} />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <CodeEditor
          label="SQL that changes this schema"
          value={sql}
          onValueChange={setSql}
          onRun={() => { if (sql.trim() && !running) void run(); }}
          placeholder={PLACEHOLDER}
          className="flex-1 border-border max-md:border-b md:border-r"
        />
        <div className="min-h-0 overflow-auto p-4 max-md:flex-1 md:w-[38%] md:shrink-0" role="log" aria-label="Output">
          {log.length === 0 && !running ? (
            <p className="text-xs leading-5 text-pretty text-muted-foreground">
              Reads CREATE, ALTER and DROP TABLE, also from a database dump, and adds a relationship for each foreign key.
              Whatever a schema can’t hold is listed here.
            </p>
          ) : (
            <ul className="space-y-1 font-mono text-xs leading-5">
              {log.map((entry, i) => (
                <li
                  key={i}
                  className={cn(
                    "flex items-start gap-2 break-words",
                    entry.type === "error" && "text-danger-soft",
                    entry.type === "left_out" && "text-warn",
                    entry.type === "ok" && "text-success",
                    entry.type === "info" && "text-muted-foreground",
                  )}
                >
                  {entry.type === "ok" ? (
                    <CheckCircle2 className="mt-1 size-3 shrink-0" aria-hidden="true" />
                  ) : entry.type === "error" ? (
                    <AlertCircle className="mt-1 size-3 shrink-0" aria-label="Error" />
                  ) : entry.type === "left_out" ? (
                    <TriangleAlert className="mt-1 size-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="w-3 shrink-0" />
                  )}
                  <span className="min-w-0">{entry.message}</span>
                </li>
              ))}
              {running && (
                <li className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                  Applying…
                </li>
              )}
              {!running && hasOk && (
                <li className="pt-2 font-sans">
                  {incomplete ? "The canvas is up to date, except for the marked lines." : "Done. The canvas is up to date."}
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
