"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CircleAlert, CircleCheck, Gauge, Loader2, Play, Plug, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "@/components/ui/code-editor";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ErrorState } from "@/components/ui/error-state";
import { InfoTip } from "@/components/ui/info-tip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dialectLabel, useConnectionsList, useExecuteQuery } from "@/features/connections";
import { useLabStore } from "@/features/lab";
import { cn, plural } from "@/lib/utils";
import type { QueryResult } from "@relatrix/contracts";

const PLACEHOLDER = `-- Runs against the selected database, for real.
-- Ctrl/⌘ + Enter runs everything here.

SELECT *
FROM users
LIMIT 20;`;

export default function SqlPage(): React.ReactElement {
  return <Suspense><SqlEditor /></Suspense>;
}

function SqlEditor(): React.ReactElement {
  const router = useRouter();
  const startConnection = useSearchParams().get("connectionId");
  const [connectionId, setConnectionId] = useState(startConnection ?? "");
  const [sql, setSql] = useState("");
  const connections = useConnectionsList();
  const query = useExecuteQuery();

  const selected = connections.data?.find((c) => c.id === connectionId);
  const canRun = selected !== undefined && sql.trim() !== "" && !query.isPending;

  const testAtScale = (): void => {
    useLabStore.getState().addQuery(sql.trim());
    router.push("/lab?kind=queries");
  };

  const run = (): void => {
    if (canRun) query.mutate({ id: connectionId, sql: sql.trim() });
  };

  return (
    <ErrorBoundary>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <h1 className="sr-only">SQL editor</h1>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-panel px-4 py-2">
          <Select value={connectionId} onValueChange={setConnectionId} disabled={!connections.data?.length}>
            <SelectTrigger aria-label="Connection" className="min-w-0 flex-1 sm:w-72 sm:flex-none">
              <SelectValue placeholder={connections.isPending ? "Loading connections…" : "Choose a connection"} />
            </SelectTrigger>
            <SelectContent>
              {connections.data?.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <InfoTip term="sqlEditor" />
          {selected && (
            <p className="hidden min-w-0 truncate text-xs text-muted-foreground md:block">
              {dialectLabel(selected.dialect)}, <span translate="no" className="font-mono">{selected.host}/{selected.database}</span>
            </p>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => { setSql(""); query.reset(); }}
              disabled={query.isPending || (!sql && !query.data && !query.error)}
            >
              Clear
            </Button>
            <Button variant="ghost" onClick={testAtScale} disabled={!sql.trim()}>
              <Gauge aria-hidden="true" />
              Test on more data
            </Button>
            <Button onClick={run} disabled={!canRun} title="Ctrl/⌘ + Enter">
              {query.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Play aria-hidden="true" />}
              {query.isPending ? "Running…" : "Run"}
            </Button>
          </div>
        </div>

        {connections.isError ? (
          <ErrorState
            title="Couldn’t load your connections"
            error={connections.error}
            onRetry={() => void connections.refetch()}
            retrying={connections.isFetching}
            className="m-4"
          />
        ) : connections.data?.length === 0 ? (
          <EmptyState
            icon={Plug}
            title="Connect a database first"
            description="The SQL editor runs queries on a saved connection."
            action={<Button asChild size="sm"><Link href="/connections">Go to connections</Link></Button>}
            className="m-4 flex-1"
          />
        ) : (
          <>
            <CodeEditor
              label="SQL query"
              value={sql}
              onValueChange={setSql}
              onRun={run}
              placeholder={PLACEHOLDER}
              className="basis-1/2 border-b border-border"
            />
            <section aria-label="Results" className="flex min-h-0 basis-1/2 flex-col bg-panel">
              <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-border px-4 text-xs">
                <h2 className="font-medium">Results</h2>
                {query.data && (
                  <p className="text-muted-foreground tabular-nums">
                    {plural(query.data.rowCount, "row")} in {query.data.executionTimeMs} ms
                  </p>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-auto" aria-live="polite">
                {query.isPending ? (
                  <Message icon={<Loader2 className="size-5 animate-spin" />} text="Running your query…" />
                ) : query.error ? (
                  <div className="m-4 flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger/10 p-3 text-danger-soft">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <pre className="min-w-0 font-mono text-xs leading-5 break-words whitespace-pre-wrap">
                      {(query.error as Error).message || "The query failed without a message."}
                    </pre>
                  </div>
                ) : query.data ? (
                  <ResultView result={query.data} />
                ) : (
                  <Message
                    icon={<Terminal className="size-5" />}
                    text={selected ? "Write a query, then press Run." : "Choose a connection to get started."}
                  />
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </ErrorBoundary>
  );
}

function Message({ icon, text }: { icon: React.ReactNode; text: string }): React.ReactElement {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-[13px] text-muted-foreground">
      <span aria-hidden="true">{icon}</span>
      {text}
    </div>
  );
}

function display(value: unknown): string {
  if (value === null) return "NULL";
  if (value === undefined) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

const CELL = "border-r border-b border-border/60 px-3 py-2 text-left font-mono";

function ResultView({ result }: { result: QueryResult }): React.ReactElement {
  if (result.fields.length === 0) {
    return (
      <p className="m-4 flex items-center gap-2.5 rounded-md border border-success/30 bg-success/10 p-3 text-[13px] text-success">
        <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
        {result.command} finished. {plural(result.rowCount, "row")} affected.
      </p>
    );
  }
  if (result.rows.length === 0) {
    return <Message icon={<CircleCheck className="size-5" />} text="The query ran and returned no rows." />;
  }
  return (
    // Separate borders: collapsed ones scroll away from a sticky header
    <table className="min-w-full border-separate border-spacing-0 text-xs">
      <thead className="sticky top-0 z-10 bg-panel-2 text-muted-foreground">
        <tr>
          <th scope="col" className={cn(CELL, "w-10 font-medium")}><span className="sr-only">Row</span></th>
          {result.fields.map((f, i) => (
            <th key={`${i}-${f.name}`} scope="col" translate="no" className={cn(CELL, "font-medium whitespace-nowrap")}>{f.name}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {result.rows.map((row, i) => (
          <tr key={i} className="hover:bg-panel-2">
            <td className={cn(CELL, "text-right text-muted-foreground tabular-nums")}>{i + 1}</td>
            {result.fields.map((f, j) => {
              const text = display(row[f.name]);
              return (
                <td
                  key={`${j}-${f.name}`}
                  title={text}
                  className={cn(CELL, "max-w-xs truncate", row[f.name] === null && "text-muted-foreground italic")}
                >
                  {text}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
