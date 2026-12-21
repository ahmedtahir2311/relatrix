"use client";

import { useRef, useState, useCallback } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Database,
  Play,
  RotateCcw,
  Terminal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { useConnectionsList } from "@/features/connections/hooks/use-connections";
import { useExecuteQuery } from "@/features/connections/hooks/use-connections";
import type { QueryResult } from "@/features/connections/api/connections.api";
import { cn } from "@/lib/utils";

const PLACEHOLDER = `-- SQL Query Runner
-- Select a connection above, write your query, then press Run or Ctrl+Enter

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);`;

export default function SqlPage(): React.ReactElement {
  const [connectionId, setConnectionId] = useState<string>("");
  const [sql, setSql] = useState("");
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const connections = useConnectionsList();
  const executeMut = useExecuteQuery();

  const selectedConn = connections.data?.find((c) => c.id === connectionId);

  const run = useCallback(async () => {
    if (!connectionId || !sql.trim()) return;
    setResult(null);
    setError(null);
    try {
      const data = await executeMut.mutateAsync({ id: connectionId, sql: sql.trim() });
      setResult(data);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message ?? (err as Error)?.message ?? "Unknown error";
      setError(msg);
    }
  }, [connectionId, sql, executeMut]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      run();
    }
    // Tab inserts spaces instead of focusing next element
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = sql.slice(0, start) + "  " + sql.slice(end);
      setSql(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const isRunnable = !!connectionId && !!sql.trim() && !executeMut.isPending;

  return (
    <ErrorBoundary>
      <div className="flex h-full flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-panel/60 px-4">
          <Terminal className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="text-sm font-semibold">SQL Editor</span>
          <span className="mx-1 h-4 w-px bg-border" />

          {/* Connection picker */}
          <div className="flex items-center gap-2">
            <Database className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <Select value={connectionId} onValueChange={setConnectionId}>
              <SelectTrigger className="h-7 w-56 text-xs">
                <SelectValue placeholder="Select a connection…" />
              </SelectTrigger>
              <SelectContent>
                {connections.isLoading ? (
                  <div className="px-3 py-2 text-xs text-muted-foreground">Loading…</div>
                ) : !connections.data?.length ? (
                  <div className="px-3 py-2 text-xs text-muted-foreground">No connections saved</div>
                ) : (
                  connections.data.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      <span className="font-medium">{c.name}</span>
                      <span className="ml-1.5 text-muted-foreground">
                        {c.host}/{c.database}
                      </span>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>

          {selectedConn && (
            <span className="rounded-md border border-border bg-panel-2 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              {selectedConn.dialect}
            </span>
          )}

          <div className="ml-auto flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs text-muted-foreground"
              onClick={() => { setSql(""); setResult(null); setError(null); }}
              disabled={!sql && !result && !error}
            >
              <RotateCcw className="mr-1.5 h-3 w-3" />
              Clear
            </Button>
            <Button
              size="sm"
              className="h-7 px-3 text-xs"
              onClick={run}
              disabled={!isRunnable}
            >
              <Play className="mr-1.5 h-3 w-3" />
              {executeMut.isPending ? "Running…" : "Run"}
              <kbd className="ml-2 hidden rounded border border-white/20 bg-white/10 px-1 text-[9px] sm:inline">
                ⌘↵
              </kbd>
            </Button>
          </div>
        </div>

        {/* Editor + Results split */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* SQL textarea */}
          <div className="relative flex-1 overflow-hidden border-b border-border min-h-0" style={{ flex: "0 0 50%" }}>
            <textarea
              ref={textareaRef}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={PLACEHOLDER}
              spellCheck={false}
              className={cn(
                "h-full w-full resize-none bg-[#0d1117] p-5 font-mono text-sm text-[#e6edf3] outline-none",
                "placeholder:text-[#484f58]",
                "selection:bg-[#264f78]",
              )}
              style={{ caretColor: "#58a6ff" }}
            />
            {/* Line numbers overlay (decorative) */}
            <div className="pointer-events-none absolute left-0 top-0 h-full w-10 border-r border-[#21262d] bg-[#0d1117]">
              {sql.split("\n").map((_, i) => (
                <div
                  key={i}
                  className="flex h-[21px] items-center justify-end pr-2 font-mono text-[11px] text-[#484f58]"
                >
                  {i + 1}
                </div>
              ))}
            </div>
            {/* Shift textarea right to make room for line numbers */}
            <style>{`textarea { padding-left: 3rem !important; }`}</style>
          </div>

          {/* Results panel */}
          <div className="flex flex-1 flex-col overflow-hidden bg-panel min-h-0" style={{ flex: "0 0 50%" }}>
            {/* Results header */}
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <ChevronDown className="h-3 w-3" />
                Results
              </div>
              {result && (
                <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {result.executionTimeMs}ms
                  </span>
                  <span className="font-mono">{result.command}</span>
                  <span>{result.rowCount} row{result.rowCount !== 1 ? "s" : ""}</span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-auto">
              {/* Idle state */}
              {!result && !error && !executeMut.isPending && (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                  <Terminal className="h-8 w-8 text-muted-foreground/20" />
                  <p className="text-sm text-muted-foreground/50">
                    {connectionId ? "Write a query and press Run" : "Select a connection to get started"}
                  </p>
                </div>
              )}

              {/* Loading */}
              {executeMut.isPending && (
                <div className="flex h-full items-center justify-center">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
                    Executing…
                  </div>
                </div>
              )}

              {/* Error */}
              {error && !executeMut.isPending && (
                <div className="m-4 rounded-md border border-danger/30 bg-danger/10 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-danger">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    Error
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-xs text-danger/90">{error}</pre>
                </div>
              )}

              {/* Success — no rows (DDL / DML) */}
              {result && !executeMut.isPending && result.rows.length === 0 && (
                <div className="m-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {result.command} — {result.rowCount} row{result.rowCount !== 1 ? "s" : ""} affected
                    <span className="ml-auto font-normal text-[11px] text-emerald-400/60">
                      {result.executionTimeMs}ms
                    </span>
                  </div>
                </div>
              )}

              {/* Success — rows table */}
              {result && !executeMut.isPending && result.rows.length > 0 && (
                <div className="overflow-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-panel-2">
                        <th className="border-b border-r border-border px-3 py-2 text-left font-mono text-[10px] font-semibold text-muted-foreground/60 w-10">
                          #
                        </th>
                        {result.fields.map((f) => (
                          <th
                            key={f.name}
                            className="border-b border-r border-border px-3 py-2 text-left font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
                          >
                            {f.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {result.rows.map((row, i) => (
                        <tr
                          key={i}
                          className="bg-panel transition-colors hover:bg-panel-2"
                        >
                          <td className="border-r border-border/40 px-3 py-2 font-mono text-[10px] text-muted-foreground/40">
                            {i + 1}
                          </td>
                          {result.fields.map((f) => {
                            const val = row[f.name];
                            const display =
                              val === null
                                ? "NULL"
                                : val === undefined
                                ? ""
                                : typeof val === "object"
                                ? JSON.stringify(val)
                                : String(val);
                            return (
                              <td
                                key={f.name}
                                className={cn(
                                  "max-w-xs truncate border-r border-border/40 px-3 py-2 font-mono",
                                  val === null && "italic text-muted-foreground/40",
                                )}
                                title={display}
                              >
                                {display}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ErrorBoundary>
  );
}
