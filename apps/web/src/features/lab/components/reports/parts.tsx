"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyText } from "@/lib/copy-text";

export function Part({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <section aria-label={title} className="space-y-2.5">
      <h3 className="text-[13px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function Sql({ sql }: { sql: string }): React.ReactElement {
  return (
    <div className="rounded-md border border-border bg-panel-2">
      <pre className="max-h-72 overflow-auto p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-muted-foreground">{sql}</pre>
      <Button size="sm" variant="ghost" className="mb-1.5 ml-1.5" onClick={() => void copyText(sql).then((ok) => ok && toast.success("SQL copied"))}>
        <Copy aria-hidden="true" />
        Copy SQL
      </Button>
    </div>
  );
}

/** 0.42 ms, 12 ms, 3.1 s */
export function formatMs(ms: number): string {
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(1)} s`;
  return `${ms >= 10 ? Math.round(ms) : Number(ms.toFixed(2))} ms`;
}
