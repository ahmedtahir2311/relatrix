"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Database, Loader2, Pencil, Plug, ShieldCheck, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConnectionsList, useDeleteConnection, useTestConnection } from "@/hooks/queries/use-connections";
import { ConnectionForm } from "./connection-form";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import type { DbConnection } from "@/types/connection.types";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

export function ConnectionList(): React.ReactElement {
  const list = useConnectionsList();
  const test = useTestConnection();
  const remove = useDeleteConnection();
  const [editing, setEditing] = useState<DbConnection | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const onTest = async (id: string): Promise<void> => {
    setTestingId(id);
    try {
      const r = await test.mutateAsync(id);
      if (r.ok) toast.success("Connection ok", { description: `${r.serverVersion} · ${r.latencyMs}ms` });
      else toast.error("Connection failed", { description: r.error });
    } catch (err) {
      toast.error("Test failed", { description: String((err as Error).message ?? err) });
    } finally {
      setTestingId(null);
    }
  };

  if (list.isLoading) {
    return (
      <div className="space-y-1 rounded-md border border-border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse bg-muted/30" />
        ))}
      </div>
    );
  }

  const rows = list.data ?? [];

  if (!rows.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-md border border-border text-center text-muted-foreground">
        <Plug className="h-8 w-8" />
        <p className="text-sm">No connections yet.</p>
        <p className="text-xs">Add one to enable Direct Seed exports.</p>
      </div>
    );
  }

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const slice = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-panel-2">
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Name
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Host
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Database
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Status
              </th>
              <th className="px-4 py-2.5 text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Last Tested
              </th>
              <th className="px-4 py-2.5 text-right text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {slice.map((c) => (
              <tr key={c.id} className="bg-panel transition-colors hover:bg-panel-2">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-panel-2">
                      <Database className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <div>
                      <div className="font-medium leading-none">{c.name}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{c.dialect}</div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="font-mono text-xs text-muted-foreground">
                    {c.host}:{c.port}
                  </span>
                  {c.ssl && (
                    <Badge variant="outline" className="ml-2 text-[9px]">SSL</Badge>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                  {c.database}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={c.status} />
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {c.lastTestedAt
                    ? formatDistanceToNow(new Date(c.lastTestedAt), { addSuffix: true })
                    : <span className="text-muted-foreground/50">Never</span>}
                  {c.lastError && (
                    <div className="mt-0.5 truncate max-w-[160px] text-[10px] text-danger" title={c.lastError}>
                      {c.lastError}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => onTest(c.id)}
                      disabled={testingId === c.id}
                    >
                      {testingId === c.id
                        ? <><Loader2 className="mr-1.5 h-3 w-3 animate-spin" />Testing…</>
                        : "Test"}
                    </Button>
                    <TooltipIconButton
                      icon={<Pencil className="h-3.5 w-3.5" />}
                      label="Edit connection"
                      className="h-7 w-7"
                      onClick={() => setEditing(c)}
                    />
                    <TooltipIconButton
                      icon={<Trash2 className={cn("h-3.5 w-3.5", deletingId === c.id ? "text-danger" : "text-muted-foreground hover:text-danger")} />}
                      label="Delete connection"
                      className="h-7 w-7"
                      disabled={deletingId === c.id}
                      onClick={() => { setDeletingId(c.id); remove.mutate(c.id, { onSettled: () => setDeletingId(null) }); }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} of {rows.length}
          </span>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2">
              {page + 1} / {totalPages}
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {editing && (
        <ConnectionForm
          edit={editing}
          open={true}
          onOpenChange={(o) => !o && setEditing(null)}
          trigger={<></>}
        />
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: DbConnection["status"] }): React.ReactElement {
  if (status === "ok") {
    return (
      <Badge className="bg-success/20 text-success">
        <ShieldCheck className="mr-1 h-3 w-3" />
        Healthy
      </Badge>
    );
  }
  if (status === "failed") {
    return <Badge className="bg-danger/20 text-danger">Failed</Badge>;
  }
  return <Badge variant="secondary">Untested</Badge>;
}
