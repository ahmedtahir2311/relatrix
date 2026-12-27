"use client";

import { CircleAlert, Lightbulb } from "lucide-react";
import { cn, formatNumber, plural } from "@/lib/utils";
import { Part, Sql, formatMs } from "./parts";
import type { RehearsalReport, RehearsedRun } from "@relatrix/contracts";

export function RehearsalReportView({ report }: { report: RehearsalReport }): React.ReactElement {
  const { direct, safer, back, badRows, advice, tables } = report;
  const broken = badRows.filter((b) => b.count !== 0);
  return (
    <div className="space-y-7">
      <Part title="How long others had to wait">
        <div className="grid gap-3 sm:grid-cols-2">
          <Outcome title="All at once" run={direct} />
          {safer && <Outcome title="In safer steps" run={safer} />}
        </div>
        <p className="text-xs text-pretty text-muted-foreground">
          On a copy with {formatNumber(tables.reduce((n, t) => n + t.rows, 0))} rows, while others kept reading and writing. Your own server will be faster or slower.
        </p>
      </Part>

      {broken.length > 0 && (
        <Part title="Rows that would stop it">
          <ul className="space-y-3">
            {broken.map((b) => (
              <li key={`${b.table}.${b.column} ${b.rule}`} className="space-y-1.5 text-xs">
                <p className="flex items-start gap-2">
                  <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden="true" />
                  <span>
                    <span translate="no" className="font-mono">{b.table}.{b.column}</span> {b.rule} in the design,{" "}
                    {b.count === null ? "but counting the rows that are not took too long." : b.rule === "is unique" ? `but ${plural(b.count, "value")} come up more than once.` : `but not in ${plural(b.count, "row")}.`}
                  </span>
                </p>
                <Sql sql={b.sql} />
              </li>
            ))}
          </ul>
        </Part>
      )}

      {advice.length > 0 && (
        <Part title="Worth another plan">
          {advice.map((a) => <p key={a} className="flex items-start gap-2 text-xs text-pretty"><Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />{a}</p>)}
        </Part>
      )}

      <Part title={safer ? "The safer steps" : "The steps"}>
        <Steps run={safer ?? direct} />
        {safer && <p className="text-xs text-muted-foreground">Run them one by one, not in a transaction.</p>}
      </Part>
      {safer && (
        <details>
          <summary className="cursor-pointer text-xs font-medium">All at once, step by step</summary>
          <div className="mt-2.5"><Steps run={direct} /></div>
        </details>
      )}
      {back && (
        <Part title={`The way back, in ${formatMs(back.totalMs)}`}>
          {back.warnings.map((w) => <p key={w} className="flex items-start gap-2 text-xs"><CircleAlert className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden="true" />{w}</p>)}
          <Sql sql={back.statements.map((s) => s.sql).join("\n")} />
        </Part>
      )}
    </div>
  );
}

function Outcome({ title, run }: { title: string; run: RehearsedRun }): React.ReactElement {
  const failed = run.statements.filter((s) => s.error).length;
  return (
    <div className="rounded-md border border-border bg-panel-2 p-3">
      <p className="text-xs font-medium">{title}</p>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-xs tabular-nums">
        <dt className="text-muted-foreground">Longest read</dt><dd>{formatMs(run.longestReadMs)}</dd>
        <dt className="text-muted-foreground">Longest write</dt><dd>{formatMs(run.longestWriteMs)}</dd>
        <dt className="text-muted-foreground">In all</dt><dd>{formatMs(run.totalMs)}</dd>
      </dl>
      {failed > 0 && <p className="mt-2 text-xs text-danger-soft">{plural(failed, "step")} failed on the made-up rows</p>}
    </div>
  );
}

function Steps({ run }: { run: RehearsedRun }): React.ReactElement {
  return (
    <ol className="divide-y divide-border/60 rounded-md border border-border bg-panel-2">
      {run.statements.map((s, i) => (
        <li key={i} className="px-3 py-2.5 text-xs">
          <div className="flex items-start justify-between gap-4">
            <code translate="no" className="min-w-0 font-mono leading-5 break-words whitespace-pre-wrap">{s.sql}</code>
            <span className="shrink-0 tabular-nums">{formatMs(s.ms)}</span>
          </div>
          {s.error ? (
            <p className="mt-1 text-danger-soft">{s.error}</p>
          ) : (
            s.blocks.map((b) => (
              <p key={b.table} className={cn("mt-1", b.what === "writes" ? "text-muted-foreground" : "text-warn")}>Blocks {b.what} on <span translate="no" className="font-mono">{b.table}</span></p>
            ))
          )}
        </li>
      ))}
    </ol>
  );
}
