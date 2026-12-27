"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, KeyRound, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { InfoTip } from "@/components/ui/info-tip";
import { Pagination } from "@/components/ui/pagination";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn, formatRelative } from "@/lib/utils";
import type { AccessKey } from "@relatrix/contracts";
import { LOG_PAGE_SIZE } from "../api/access-keys.api";
import { useAccessKeys, useAccessLog, useDeleteAccessKey } from "../hooks/use-access-keys";
import { NewKeyDialog } from "./new-key-dialog";

/** What a tool is called in the log. */
const TOOLS: Record<string, string> = {
  list_schemas: "Listed schemas",
  get_schema: "Read a schema",
  propose_change: "Proposed a change",
  list_databases: "Listed databases",
  generate_data: "Generated data",
  get_generation: "Read a generation",
};

/** Lets coding assistants use Relatrix, and shows what they did. */
export function AccessKeysSection(): React.ReactElement {
  const keys = useAccessKeys();
  const [making, setMaking] = useState(false);
  const [deleting, setDeleting] = useState<AccessKey | null>(null);
  const remove = useDeleteAccessKey();

  const onDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success(`${deleting.name} can’t use Relatrix any more`);
      setDeleting(null);
    } catch (err) {
      toast.error("Couldn’t delete the key", { description: (err as Error).message });
    }
  };

  return (
    <section aria-labelledby="assistants">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="assistants" className="flex items-center gap-1 text-base font-semibold">AI assistants<InfoTip term="accessKey" /></h2>
          <p className="mt-1 max-w-prose text-[13px] text-pretty text-muted-foreground">
            Let Claude Code, Cursor and others read your designs, propose changes and generate data. Each gets its own key, with your limits.
          </p>
        </div>
        <Button variant="outline" onClick={() => setMaking(true)}><Plus aria-hidden="true" />New key</Button>
      </div>

      {keys.isPending ? (
        <div role="status" aria-label="Loading keys" className="h-20 animate-pulse rounded-lg bg-panel" />
      ) : keys.isError ? (
        <ErrorState title="Couldn’t load your keys" error={keys.error} onRetry={() => void keys.refetch()} retrying={keys.isFetching} />
      ) : keys.data.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-5 py-6 text-[13px] text-muted-foreground">No assistant can use your account.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-panel">
          {keys.data.map((k) => <KeyRow key={k.id} accessKey={k} onDelete={() => setDeleting(k)} />)}
        </ul>
      )}

      <Log />

      {making && <NewKeyDialog onClose={() => setMaking(false)} />}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete the key ${deleting?.name ?? ""}?`}
        description="The assistant that uses it loses access at once. Proposals it already made stay."
        confirmLabel="Delete key"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={() => void onDelete()}
      />
    </section>
  );
}

function KeyRow({ accessKey: k, onDelete }: { accessKey: AccessKey; onDelete: () => void }): React.ReactElement {
  const may = ["Reads", k.canPropose && "proposes changes", k.canGenerate && "generates data"].filter(Boolean).join(", ");
  return (
    <li className="flex items-start gap-4 p-5">
      <KeyRound className={cn("mt-0.5 size-5 shrink-0 max-sm:hidden", k.status === "active" ? "text-brand" : "text-muted-foreground")} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-[13px]">
        <h3 className="text-sm font-medium break-words">{k.name}</h3>
        <p className="mt-0.5 break-words">{may}</p>
        <p className="mt-0.5 break-words text-muted-foreground">
          {k.schemas === null ? "All schemas" : k.schemas.length === 0 ? "Its schemas are deleted" : k.schemas.map((s) => s.name).join(", ")}
          {k.connections.length > 0 && `. Fills ${k.connections.map((c) => c.name).join(", ")}`}
        </p>
        <p className={cn("mt-2 text-xs", k.status === "active" ? "text-muted-foreground" : "text-warn")}>
          {k.status === "ended" ? "Stopped working when your password changed. " : k.status === "expired" ? "Out of date. " : ""}
          Ends in {k.keyEnd}. {k.lastUsedAt ? `Last used ${formatRelative(k.lastUsedAt)}` : "Never used"}.
          {k.status === "active" && k.expiresAt && ` Works until ${new Date(k.expiresAt).toLocaleDateString()}.`}
        </p>
      </div>
      <TooltipIconButton icon={<Trash2 />} label={`Delete ${k.name}`} onClick={onDelete} />
    </li>
  );
}

function Log(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const log = useAccessLog(page, open);
  return (
    <details className="mt-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="w-fit cursor-pointer text-[13px] text-muted-foreground hover:text-foreground">What assistants did</summary>
      <div className="mt-3 space-y-3">
        {log.isError ? (
          <ErrorState title="Couldn’t load the log" error={log.error} onRetry={() => void log.refetch()} retrying={log.isFetching} />
        ) : !log.data ? (
          <p role="status" className="text-xs text-muted-foreground">Loading…</p>
        ) : log.data.data.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nothing in the last 90 days.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border text-[13px]">
            {log.data.data.map((e) => (
              <li key={e.id} className="flex items-start gap-3 px-4 py-2.5">
                {e.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-label="Refused" />}
                <div className="min-w-0 flex-1">
                  <p>{TOOLS[e.tool] ?? e.tool}<span className="text-muted-foreground"> · {e.keyName}</span></p>
                  <p className="text-xs break-words text-muted-foreground">{e.detail}</p>
                </div>
                <time dateTime={e.createdAt} className="shrink-0 text-xs text-muted-foreground">{formatRelative(e.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
        {log.data && <Pagination page={page} pageSize={LOG_PAGE_SIZE} total={log.data.meta.total} onPageChange={setPage} />}
      </div>
    </details>
  );
}
