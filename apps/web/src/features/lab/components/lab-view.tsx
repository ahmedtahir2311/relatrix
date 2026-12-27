"use client";

import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/ui/empty-state";
import { useSchemasList } from "@/features/schemas";
import { cn, formatRelative } from "@/lib/utils";
import { useLabInfo, useLabRuns, useStartLabRun } from "../hooks/use-lab";
import { FORMS } from "./forms";
import { Picker } from "./pickers";
import { RunView } from "./run-view";
import type { LabKind, StartLabRunRequest } from "@relatrix/contracts";

const KINDS: Array<{ id: LabKind; label: string; about: string }> = [
  { id: "rehearsal", label: "Rehearse an update", about: "Runs your next database update on a full-size copy first: how long it takes, what it blocks, and what would stop it." },
  { id: "queries", label: "Test queries", about: "Runs your queries on 10 and 100 times the data, and finds the indexes that keep them fast." },
  { id: "tenants", label: "Check tenants", about: "Fills two tenants, signs in as one, and tries to reach the other’s rows." },
  { id: "live", label: "Live data", about: "Keeps new orders, edits and cancellations coming into your own database, to test dashboards and jobs in motion." },
];

interface Props {
  startKind?: LabKind;
  startSchemaId?: string;
}

/** Tests of a design against its data. */
export function LabView({ startKind = "rehearsal", startSchemaId }: Props): React.ReactElement {
  const [kind, setKind] = useState<LabKind>(startKind);
  const [picked, setPicked] = useState(startSchemaId);
  const [selected, setSelected] = useState<Partial<Record<LabKind, string>>>({});
  const schemas = useSchemasList();
  const info = useLabInfo();
  const runs = useLabRuns(kind);
  const start = useStartLabRun();

  const schemaId = picked ?? schemas.data?.[0]?.id;
  const runId = selected[kind] ?? runs.data?.[0]?.id;
  const { about } = KINDS.find((k) => k.id === kind)!;
  const Form = FORMS[kind];
  const isOff = kind !== "live" && info.data?.sandbox === false;

  const onStart = async (request: StartLabRunRequest): Promise<void> => {
    try {
      const run = await start.mutateAsync(request);
      setSelected((s) => ({ ...s, [request.kind]: run.id }));
    } catch (err) {
      toast.error("Couldn’t start it", { description: (err as Error).message });
    }
  };

  return (
    <div className="space-y-6">
      <div role="group" aria-label="What to test" className="flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            aria-pressed={kind === k.id}
            onClick={() => setKind(k.id)}
            className={cn("min-h-9 rounded-md px-3 text-[13px] font-medium transition-colors", kind === k.id ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-panel-2 hover:text-foreground")}
          >
            {k.label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-4">
          <p className="text-[13px] text-pretty text-muted-foreground">{about}</p>
          {isOff ? (
            <p role="status" className="rounded-md border border-border bg-panel-2 px-3 py-2.5 text-xs text-pretty">
              This needs a test database, so that nothing real is touched. Connect one under <Link href="/integrations" className="text-brand underline underline-offset-4">Integrations</Link>.
            </p>
          ) : schemas.data?.length === 0 ? (
            <p className="text-xs text-muted-foreground">Create a schema first.</p>
          ) : (
            schemaId && (
              <>
                <Picker label="Schema" value={schemaId} placeholder="" options={(schemas.data ?? []).map((s) => ({ value: s.id, label: s.name }))} onChange={setPicked} />
                {/* Choices in it belong to one schema */}
                <Form key={schemaId} schemaId={schemaId} pending={start.isPending} onStart={(r) => void onStart(r)} />
              </>
            )
          )}
          {(runs.data?.length ?? 0) > 1 && (
            <nav aria-label="Earlier runs" className="border-t border-border pt-4">
              <h2 className="mb-1.5 text-xs font-medium text-muted-foreground">Earlier runs</h2>
              <ul>
                {runs.data!.map((r) => (
                  <li key={r.id}>
                    <button type="button" aria-current={r.id === runId ? "true" : undefined} onClick={() => setSelected((s) => ({ ...s, [kind]: r.id }))} className={cn("flex min-h-8 w-full items-center justify-between gap-3 rounded-md px-2 text-xs transition-colors hover:bg-panel-2", r.id === runId && "bg-panel-2")}>
                      <span translate="no" className="truncate font-mono">{r.schemaName}</span>
                      <span className="shrink-0 text-muted-foreground">{r.status === "failed" ? "failed, " : ""}{formatRelative(r.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        <div className="min-w-0">
          {runId ? <RunView key={runId} runId={runId} onAgain={(r) => void onStart(r)} /> : (
            <EmptyState icon={FlaskConical} title="Nothing tested yet" description="What a run finds appears here." />
          )}
        </div>
      </div>
    </div>
  );
}
