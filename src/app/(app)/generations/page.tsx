"use client";

import { useState } from "react";
import { Database, Layers, Sparkles } from "lucide-react";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { GenerationPanel } from "@/components/generation/generation-panel";
import { useSchemasList } from "@/hooks/queries/use-schemas";
import { useSchema } from "@/hooks/queries/use-schemas";
import { cn } from "@/lib/utils";
import type { SchemaSummary } from "@/types/schema.types";

export default function GenerationsPage(): React.ReactElement {
  const schemas = useSchemasList();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <ErrorBoundary>
      <div className="flex flex-1 overflow-hidden">
        {/* Left — schema picker */}
        <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-panel">
          <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Select Schema
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2">
            {schemas.isLoading ? (
              <div className="space-y-1 px-1 pt-1">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-14 animate-pulse rounded-md bg-muted/30" />
                ))}
              </div>
            ) : !schemas.data?.length ? (
              <div className="flex flex-col items-center gap-2 p-6 text-center text-xs text-muted-foreground">
                <Layers className="h-6 w-6 text-muted-foreground/40" />
                No schemas yet. Create one first.
              </div>
            ) : (
              schemas.data.map((s) => (
                <SchemaCard
                  key={s.id}
                  schema={s}
                  active={selectedId === s.id}
                  onSelect={() => setSelectedId(s.id)}
                />
              ))
            )}
          </div>
        </aside>

        {/* Right — generation config */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Header */}
          <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-panel/60 px-6">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="font-semibold tracking-tight">Data Generation</span>
            {selectedId && <ActiveSchemaChip schemaId={selectedId} />}
          </div>

          {selectedId ? (
            <GenerationConfig schemaId={selectedId} />
          ) : (
            <EmptyPicker />
          )}
        </div>
      </div>
    </ErrorBoundary>
  );
}

function SchemaCard({
  schema,
  active,
  onSelect,
}: {
  schema: SchemaSummary;
  active: boolean;
  onSelect: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "mb-0.5 flex w-full items-start gap-2.5 rounded-md px-2.5 py-2.5 text-left transition",
        active
          ? "bg-primary/15 text-foreground ring-1 ring-primary/30"
          : "text-muted-foreground hover:bg-panel-2 hover:text-foreground",
      )}
    >
      <div className={cn(
        "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
        active ? "bg-primary/20 text-primary" : "bg-panel-3 text-muted-foreground",
      )}>
        <Database className="h-3 w-3" />
      </div>
      <div className="min-w-0">
        <div className={cn("truncate font-mono text-xs font-medium", active && "text-foreground")}>
          {schema.name}
        </div>
        {schema.description && (
          <div className="truncate text-[10px] text-muted-foreground">{schema.description}</div>
        )}
        <div className="mt-0.5 text-[10px] text-muted-foreground/60">
          {schema.tableCount} {schema.tableCount === 1 ? "table" : "tables"}
        </div>
      </div>
    </button>
  );
}

function ActiveSchemaChip({ schemaId }: { schemaId: string }): React.ReactElement {
  const schema = useSchema(schemaId);
  if (!schema.data) return <></>;
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] text-primary">
      <Database className="h-3 w-3" />
      {schema.data.name}
    </span>
  );
}

function GenerationConfig({ schemaId }: { schemaId: string }): React.ReactElement {
  const schema = useSchema(schemaId);

  if (schema.isLoading || !schema.data) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-8 py-6">
        <GenerationPanel schema={schema.data} />
      </div>
    </div>
  );
}

function EmptyPicker(): React.ReactElement {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-panel-2">
        <Sparkles className="h-7 w-7 text-muted-foreground/40" />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">Select a schema</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Choose a schema from the left to configure and run data generation.
        </p>
      </div>
    </div>
  );
}
