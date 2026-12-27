"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { Database, FlaskConical, Play, SearchX, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import { SearchInput } from "@/components/ui/search-input";
import { PageHeader } from "@/components/layout/page-header";
import { CreateSchemaDialog, ImportSchemaDialog, useDeleteSchema, useSchemasList } from "@/features/schemas";
import { cn, formatRelative, plural } from "@/lib/utils";
import type { SchemaSummary } from "@relatrix/contracts";

export default function SchemasPage(): React.ReactElement {
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search.trim());
  const schemas = useSchemasList(query || undefined);
  const remove = useDeleteSchema();
  const [deleting, setDeleting] = useState<SchemaSummary | null>(null);

  const onDelete = async (): Promise<void> => {
    if (!deleting) return;
    try {
      await remove.mutateAsync(deleting.id);
      toast.success(`Deleted ${deleting.name}`);
      setDeleting(null);
    } catch (err) {
      toast.error(`Couldn’t delete ${deleting.name}`, { description: (err as Error).message });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
        <PageHeader
          title="Schemas"
          info="schema"
          description="Plan the tables of a database here, then fill them with realistic data."
          action={<div className="flex flex-wrap gap-2"><ImportSchemaDialog /><CreateSchemaDialog shortcut /></div>}
        />

        <SearchInput label="Search schemas" value={search} onValueChange={setSearch} placeholder="Search schemas…" />

        {schemas.isPending ? (
          <div role="status" aria-label="Loading schemas" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-lg bg-panel" />
            ))}
          </div>
        ) : schemas.isError ? (
          <ErrorState
            title="Couldn’t load your schemas"
            error={schemas.error}
            onRetry={() => void schemas.refetch()}
            retrying={schemas.isFetching}
          />
        ) : schemas.data.length > 0 ? (
          <ul
            className={cn(
              "grid grid-cols-1 gap-4 transition-opacity md:grid-cols-2 xl:grid-cols-3",
              schemas.isPlaceholderData && "opacity-60",
            )}
          >
            {schemas.data.map((s) => (
              <SchemaCard key={s.id} schema={s} onDelete={() => setDeleting(s)} />
            ))}
          </ul>
        ) : query ? (
          <EmptyState
            icon={SearchX}
            title={`No schemas match “${query}”`}
            description="Check the spelling, or search for part of the name."
            action={<Button size="sm" variant="outline" onClick={() => setSearch("")}>Clear search</Button>}
          />
        ) : (
          <EmptyState
            icon={Database}
            title="No schemas yet"
            description="Start from an empty canvas, a ready-made design, or a database you already have."
            action={<CreateSchemaDialog />}
          />
        )}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "schema"}?`}
        description={
          deleting?.tableCount
            ? `Its ${plural(deleting.tableCount, "table")} and ${plural(deleting.relationshipCount, "relationship")} will be deleted too. This can’t be undone.`
            : "This can’t be undone."
        }
        confirmLabel="Delete schema"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}

function SchemaCard({ schema: s, onDelete }: { schema: SchemaSummary; onDelete: () => void }): React.ReactElement {
  return (
    <li className="group relative flex flex-col rounded-lg border border-border bg-panel p-5 transition-colors focus-within:border-primary/60 hover:border-primary/60 hover:bg-panel-2">
      <h2 className="pr-8 font-mono text-sm font-semibold">
        {/* The link covers the card; the menu sits above it */}
        <Link href={`/schemas/${s.id}`} translate="no" className="block truncate after:absolute after:inset-0 after:rounded-lg">
          {s.name}
        </Link>
      </h2>
      <p className="mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-5 text-pretty text-muted-foreground">
        {s.description || "No description"}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 text-xs text-muted-foreground tabular-nums">
        <span>{plural(s.tableCount, "table")}, {plural(s.relationshipCount, "relationship")}</span>
        <span className="shrink-0" title={new Date(s.updatedAt).toLocaleString()}>{formatRelative(s.updatedAt)}</span>
      </div>
      <MoreMenu label={`Actions for ${s.name}`} className="absolute top-3 right-3 z-10 pointer-coarse:top-1.5 pointer-coarse:right-1.5">
        <DropdownMenuItem asChild>
          <Link href={`/schemas/${s.id}?panel=generate`}><Play aria-hidden="true" />Generate data</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/lab?schemaId=${s.id}`}><FlaskConical aria-hidden="true" />Test in the Lab</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 aria-hidden="true" />Delete</DropdownMenuItem>
      </MoreMenu>
    </li>
  );
}
