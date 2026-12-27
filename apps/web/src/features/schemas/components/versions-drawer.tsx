"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SideDrawer } from "@/components/ui/side-drawer";
import { ComparisonView, useCompareSchema } from "@/features/migration";
import { formatRelative, plural } from "@/lib/utils";
import { useRestoreVersion, useSaveVersion, useSchemaVersions } from "../hooks/use-schemas";
import { saveVersionSchema, type Schema, type SchemaComparison, type SchemaVersion } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
}

/** Kept states of the design: save one, see what changed since, go back. */
export function VersionsDrawer({ schema, open, onClose }: Props): React.ReactElement {
  const versions = useSchemaVersions(schema.id, open);
  const save = useSaveVersion(schema.id);
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const parsed = saveVersionSchema.safeParse({ label });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    try {
      await save.mutateAsync(parsed.data);
      setLabel("");
      toast.success("Version saved");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <SideDrawer title="Versions" open={open} onClose={onClose}>
      <form onSubmit={(e) => void onSave(e)} noValidate className="space-y-3">
        <Field label="Save this design as" info="versions" error={error}>
          <Input value={label} maxLength={100} placeholder="Before the checkout rework" onChange={(e) => { setLabel(e.target.value); setError(null); }} />
        </Field>
        <Button type="submit" className="w-full" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save version"}</Button>
      </form>

      <div className="mt-6 border-t border-border pt-5">
        {versions.isPending ? (
          <p role="status" className="text-xs text-muted-foreground">Loading versions…</p>
        ) : versions.isError ? (
          <ErrorState title="Couldn’t load the versions" error={versions.error} onRetry={() => void versions.refetch()} retrying={versions.isFetching} />
        ) : versions.data.length === 0 ? (
          <p className="text-xs text-pretty text-muted-foreground">
            No versions yet. One is also kept whenever you import a database or change one.
          </p>
        ) : (
          <ul className="space-y-3">
            {versions.data.map((v) => <VersionItem key={v.id} schema={schema} version={v} />)}
          </ul>
        )}
      </div>
    </SideDrawer>
  );
}

function VersionItem({ schema, version }: { schema: Schema; version: SchemaVersion }): React.ReactElement {
  const compare = useCompareSchema();
  const restore = useRestoreVersion(schema.id);
  const [result, setResult] = useState<{ comparison: SchemaComparison; version: number } | null>(null);
  const comparison = result?.version === schema.version ? result.comparison : null;

  const onCompare = async (): Promise<void> => {
    if (comparison) {
      setResult(null);
      return;
    }
    try {
      setResult({ comparison: await compare.mutateAsync({ schemaId: schema.id, versionId: version.id }), version: schema.version });
    } catch (err) {
      toast.error("Couldn’t compare", { description: (err as Error).message });
    }
  };

  const onRestore = async (): Promise<void> => {
    try {
      await restore.mutateAsync(version.id);
      toast.success(`Back to ${version.label}`, { description: "The design you had is kept as a version." });
    } catch (err) {
      toast.error("Couldn’t go back", { description: (err as Error).message });
    }
  };

  return (
    <li className="rounded-md border border-border bg-panel-2 p-3">
      <p className="text-[13px] font-medium break-words">{version.label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums" title={new Date(version.createdAt).toLocaleString()}>
        {formatRelative(version.createdAt)}, {plural(version.tableCount, "table")}
      </p>
      <div className="mt-2.5 flex gap-2">
        <Button size="sm" variant="outline" aria-expanded={comparison !== null} aria-label={`Changes since ${version.label}`} onClick={() => void onCompare()} disabled={compare.isPending}>
          {compare.isPending ? "Comparing…" : "Changes since"}
        </Button>
        <Button size="sm" variant="ghost" aria-label={`Go back to ${version.label}`} onClick={() => void onRestore()} disabled={restore.isPending}>
          {restore.isPending ? "Going back…" : "Go back"}
        </Button>
      </div>
      {comparison && (
        <div className="mt-3 border-t border-border pt-3">
          {comparison.changes.length === 0 ? (
            <p role="status" className="text-xs text-muted-foreground">Nothing in the tables has changed since.</p>
          ) : (
            <ComparisonView comparison={comparison} />
          )}
        </div>
      )}
    </li>
  );
}
