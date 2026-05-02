"use client";

import { useState } from "react";
import { Database, Pencil, Plug, ShieldCheck, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConnectionsList, useDeleteConnection, useTestConnection } from "@/hooks/queries/use-connections";
import { ConnectionForm } from "./connection-form";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import type { DbConnection } from "@/types/connection.types";
import { toast } from "sonner";

export function ConnectionList(): React.ReactElement {
  const list = useConnectionsList();
  const test = useTestConnection();
  const remove = useDeleteConnection();
  const [editing, setEditing] = useState<DbConnection | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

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
      <div className="space-y-2 p-4">
        {[0, 1].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-md bg-muted/40" />
        ))}
      </div>
    );
  }

  if (!list.data?.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-center text-muted-foreground">
        <Plug className="h-8 w-8" />
        <p className="text-sm">No connections yet.</p>
        <p className="text-xs">Add one to enable Direct Seed exports.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2 p-4">
      {list.data.map((c) => (
        <div
          key={c.id}
          className="flex items-center justify-between rounded-lg border border-border bg-panel p-4"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-panel-2">
              <Database className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">{c.name}</span>
                {c.status === "ok" && (
                  <Badge className="bg-success/20 text-success">
                    <ShieldCheck className="mr-1 h-3 w-3" />
                    healthy
                  </Badge>
                )}
                {c.status === "failed" && (
                  <Badge className="bg-danger/20 text-danger">failed</Badge>
                )}
                {c.status === "untested" && <Badge variant="secondary">untested</Badge>}
                {c.ssl && <Badge variant="outline" className="text-[10px]">SSL</Badge>}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                {c.dialect}://{c.username}@{c.host}:{c.port}/{c.database}
              </div>
              <div className="text-[10px] text-muted-foreground">
                {c.lastTestedAt
                  ? `Tested ${formatDistanceToNow(new Date(c.lastTestedAt), { addSuffix: true })}`
                  : "Never tested"}
              </div>
              {c.lastError && (
                <div className="mt-0.5 text-[10px] text-danger">{c.lastError}</div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => onTest(c.id)} disabled={testingId === c.id}>
              {testingId === c.id ? "Testing…" : "Test"}
            </Button>
            <TooltipIconButton
              icon={<Pencil className="h-3.5 w-3.5" />}
              label="Edit connection"
              onClick={() => setEditing(c)}
            />
            <TooltipIconButton
              icon={<Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-danger" />}
              label="Delete connection"
              disabled={deletingId === c.id}
              onClick={() => { setDeletingId(c.id); remove.mutate(c.id); }}
            />
          </div>
        </div>
      ))}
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
