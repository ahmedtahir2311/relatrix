"use client";

import { useState } from "react";
import { GitCompareArrows, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { plural } from "@/lib/utils";
import { useCompareSchema, useUpdateDatabase } from "../hooks/use-migrations";
import { ComparisonView } from "./comparison-view";
import { ConnectionSelect } from "./connection-select";
import type { Schema, SchemaComparison } from "@relatrix/contracts";

/** Compares the design with a database, and changes the database after a look at what would happen. */
export function UpdatePanel({ schema }: { schema: Schema }): React.ReactElement {
  const [connectionId, setConnectionId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<{ comparison: SchemaComparison; version: number } | null>(null);
  const [allowDataLoss, setAllowDataLoss] = useState(false);
  const compare = useCompareSchema();
  const update = useUpdateDatabase();

  // An edit after comparing makes the result out of date
  const comparison = result?.version === schema.version ? result.comparison : null;
  const losesData = comparison?.changes.some((c) => c.risk === "loses_data") ?? false;

  const forget = (): void => {
    setResult(null);
    setAllowDataLoss(false);
    setFailure(null);
  };

  const onCompare = async (): Promise<void> => {
    if (!connectionId) {
      setError("Select a connection to compare with");
      return;
    }
    forget();
    try {
      setResult({ comparison: await compare.mutateAsync({ schemaId: schema.id, connectionId }), version: schema.version });
    } catch (err) {
      setFailure((err as Error).message);
    }
  };

  const onUpdate = async (): Promise<void> => {
    if (!connectionId || !comparison) return;
    setFailure(null);
    try {
      const { fingerprint } = comparison;
      const job = await update.mutateAsync({ schemaId: schema.id, connectionId, fingerprint, allowDataLoss });
      toast.success("Database updated", { description: `${plural(job.tablesApplied, "table")} changed` });
      forget();
    } catch (err) {
      setFailure((err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <ConnectionSelect
        label="Database to update"
        value={connectionId}
        error={error}
        onChange={(id) => { setConnectionId(id); setError(null); forget(); }}
      />

      <Button
        variant={comparison ? "secondary" : "default"}
        className="w-full"
        onClick={() => void onCompare()}
        disabled={compare.isPending || update.isPending || schema.tables.length === 0}
      >
        {compare.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <GitCompareArrows aria-hidden="true" />}
        {compare.isPending ? "Comparing…" : comparison ? "Compare again" : "Compare"}
      </Button>

      {result && !comparison && (
        <p role="status" className="text-xs text-muted-foreground">The design has changed since you compared. Compare again.</p>
      )}

      {comparison && (
        <>
          <p role="status" className="text-[13px] font-medium">
            {comparison.changes.length === 0 ? "The database matches the design." : `${plural(comparison.changes.length, "change")} to make`}
          </p>
          <ComparisonView comparison={comparison} />
        </>
      )}

      {failure && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs break-words text-danger-soft">{failure}</p>
      )}

      {comparison && comparison.changes.length > 0 && (
        <div className="space-y-4 border-t border-border pt-4">
          {losesData && (
            <Switch
              label="Delete the data listed above"
              hint="This can’t be undone. Make a backup first if you may need it."
              checked={allowDataLoss}
              onChange={setAllowDataLoss}
            />
          )}
          <Button
            variant={losesData ? "destructive" : "default"}
            className="w-full"
            onClick={() => void onUpdate()}
            disabled={update.isPending || compare.isPending || (losesData && !allowDataLoss)}
          >
            {update.isPending ? "Updating…" : "Update database"}
          </Button>
        </div>
      )}
    </div>
  );
}
