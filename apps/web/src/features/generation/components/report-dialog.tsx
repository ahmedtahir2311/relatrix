"use client";

import { useState } from "react";
import { Check, CircleAlert, ClipboardList, Copy, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { copyText } from "@/lib/copy-text";
import { saveBlob } from "@/lib/save-blob";
import { formatNumber, plural } from "@/lib/utils";
import { useGeneration, useGenerationReport } from "../hooks/use-generations";
import type { Answer, GenerationReport } from "@relatrix/contracts";

/** For a job that was only just finished: whether it has a report is asked again. */
export function JobReport({ jobId, name }: { jobId: string; name: string }): React.ReactElement | null {
  const job = useGeneration(jobId);
  return job.data?.hasReport ? <ReportButton jobId={jobId} name={name} /> : null;
}

/** Opens what a job says about its rows. */
export function ReportButton({ jobId, name }: { jobId: string; name: string }): React.ReactElement {
  const [open, setOpen] = useState(false);
  const report = useGenerationReport(jobId, open);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="h-7">
          <ClipboardList aria-hidden="true" />
          Report
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-0 p-0 sm:max-w-[680px]">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle>What these rows contain</DialogTitle>
          <DialogDescription>Check your reports and your app against this.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 space-y-7 overflow-y-auto overscroll-contain px-6 py-5">
          {report.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">Loading the report…</p>
          ) : report.isError ? (
            <ErrorState title="Couldn’t load the report" error={report.error} onRetry={() => void report.refetch()} retrying={report.isFetching} />
          ) : (
            <Report report={report.data} />
          )}
        </div>
        {report.data && (
          <div className="border-t border-border px-6 py-3">
            <Button size="sm" variant="ghost" onClick={() => saveBlob(new Blob([JSON.stringify(report.data, null, 2)], { type: "application/json" }), `${name}-report.json`)}>
              <Download aria-hidden="true" />
              Download as JSON
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Report({ report }: { report: GenerationReport }): React.ReactElement {
  const missing = report.refusals.filter((r) => r.refused === false);
  const wasTried = report.refusals.some((r) => r.refused !== undefined);
  return (
    <>
      {report.answers.length > 0 && (
        <section aria-label="Answer key" className="space-y-4">
          <h3 className="text-[13px] font-semibold">Answer key</h3>
          {report.answers.map((a) => <AnswerItem key={a.question} answer={a} />)}
        </section>
      )}

      {report.refusals.length > 0 && (
        <section aria-label="Rows to refuse" className="space-y-3">
          <h3 className="text-[13px] font-semibold">Rows the database must refuse</h3>
          {wasTried && (
            <p role="status" className="flex items-start gap-2 text-xs">
              {missing.length === 0 ? <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" /> : <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-danger" aria-hidden="true" />}
              {missing.length === 0
                ? `Your database refused all ${report.refusals.length}.`
                : `Your database took ${plural(missing.length, "row")} it should not have. They were taken out again, but the rule is missing.`}
            </p>
          )}
          <ul className="space-y-2">
            {(missing.length > 0 ? missing : report.refusals).map((r) => (
              <li key={`${r.table} ${r.test}`}>
                <details className="rounded-md border border-border bg-panel-2">
                  <summary className="cursor-pointer px-3 py-2 text-xs"><span translate="no" className="font-mono">{r.table}</span>: {r.test}</summary>
                  <Sql sql={r.sql} />
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      {report.difficult.length > 0 && (
        <section aria-label="Difficult rows" className="space-y-3">
          <h3 className="text-[13px] font-semibold">{plural(report.difficultTotal, "difficult row")}</h3>
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-panel-2 text-muted-foreground">
                <tr><th className="px-3 py-2 font-medium">Row</th><th className="px-3 py-2 font-medium">Column</th><th className="px-3 py-2 font-medium">Tests</th></tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {report.difficult.slice(0, 200).map((d, i) => (
                  // A row can hold only one difficult value of a column
                  <tr key={`${d.table} ${Object.values(d.key).join()} ${d.column} ${i}`}>
                    <td translate="no" className="max-w-48 truncate px-3 py-2 font-mono">{d.table} {Object.values(d.key).join(", ")}</td>
                    <td translate="no" className="px-3 py-2 font-mono">{d.column}</td>
                    <td className="px-3 py-2">{d.test}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.difficultTotal > 200 && <p className="text-xs text-muted-foreground">The first 200 of {formatNumber(report.difficultTotal)}. Download the report for up to 1,000.</p>}
        </section>
      )}
    </>
  );
}

function AnswerItem({ answer }: { answer: Answer }): React.ReactElement {
  return (
    <article className="rounded-md border border-border bg-panel-2">
      <p className="px-3 pt-3 text-[13px] font-medium text-pretty">{answer.question}</p>
      <div className="max-h-56 overflow-auto px-3 py-2">
        <table className="text-left font-mono text-xs tabular-nums">
          <thead className="text-muted-foreground"><tr>{answer.columns.map((c) => <th key={c} className="py-1 pr-6 font-normal">{c}</th>)}</tr></thead>
          <tbody>
            {answer.rows.map((r) => <tr key={r.join()}>{r.map((v, i) => <td key={answer.columns[i]} className="py-0.5 pr-6">{v}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <details className="border-t border-border">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium">The SQL that proves it</summary>
        <Sql sql={answer.sql} />
      </details>
    </article>
  );
}

function Sql({ sql }: { sql: string }): React.ReactElement {
  return (
    <div className="border-t border-border">
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-5 text-muted-foreground">{sql}</pre>
      <Button size="sm" variant="ghost" className="mb-2 ml-2" onClick={() => void copyText(sql).then((ok) => ok && toast.success("SQL copied"))}>
        <Copy aria-hidden="true" />
        Copy SQL
      </Button>
    </div>
  );
}
