"use client";

import Link from "next/link";
import { useState } from "react";
import { Pencil, Plug, SearchX, Trash2, Terminal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import { cn } from "@/lib/utils";
import { useConnectionsList, useDeleteConnection } from "../hooks/use-connections";
import { dialectLabel } from "../lib/dialects";
import { ConnectionDetailsDialog } from "./connection-details-dialog";
import { ConnectionForm } from "./connection-form";
import { ConnectionStatus } from "./connection-status";
import type { DbConnection } from "@relatrix/contracts";

const PAGE_SIZE = 10;
const HEAD = "px-4 py-2.5 text-left text-xs font-medium text-muted-foreground";

function matches(c: DbConnection, query: string): boolean {
  return [c.name, c.host, c.database, c.username, dialectLabel(c.dialect)].some((v) => v.toLowerCase().includes(query));
}

export function ConnectionList(): React.ReactElement {
  const list = useConnectionsList();
  const remove = useDeleteConnection();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DbConnection | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  if (list.isPending) {
    return (
      <div role="status" aria-label="Loading connections" className="space-y-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 animate-pulse rounded-lg bg-panel" />
        ))}
      </div>
    );
  }

  if (list.isError) {
    return (
      <ErrorState
        title="Couldn’t load your connections"
        error={list.error}
        onRetry={() => void list.refetch()}
        retrying={list.isFetching}
      />
    );
  }

  const rows = list.data;
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Plug}
        title="No connections yet"
        description="Save a database to seed it directly, run migrations, or query it in the SQL editor."
        action={<ConnectionForm />}
      />
    );
  }

  const query = search.trim().toLowerCase();
  const filtered = query ? rows.filter((c) => matches(c, query)) : rows;
  // Deleting the last row of the last page must not leave an empty page
  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const current = Math.min(page, lastPage);
  const slice = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  // Looked up in the list, so an open dialog follows its updates
  const editing = rows.find((c) => c.id === editingId);
  const viewing = rows.find((c) => c.id === viewingId);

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
    <div className="space-y-4">
      <SearchInput
        label="Search connections"
        value={search}
        onValueChange={(value) => { setSearch(value); setPage(0); }}
        placeholder="Search by name, host, or database…"
      />

      {filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={`No connections match “${search.trim()}”`}
          description="Check the spelling, or search for part of the host."
          action={<Button size="sm" variant="outline" onClick={() => setSearch("")}>Clear search</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border">
          <table className="w-full text-[13px]">
            <thead className="border-b border-border bg-panel-2">
              <tr>
                <th scope="col" className={HEAD}>Name</th>
                <th scope="col" className={cn(HEAD, "hidden md:table-cell")}>Host</th>
                <th scope="col" className={cn(HEAD, "hidden lg:table-cell")}>Database</th>
                <th scope="col" className={cn(HEAD, "hidden sm:table-cell")}>Status</th>
                <th scope="col" className={HEAD}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {slice.map((c) => (
                <tr key={c.id} className="relative bg-panel transition-colors hover:bg-panel-2">
                  <td className="max-w-0 min-w-32 px-4 py-3 sm:w-[32%]">
                    {/* This button covers the row; the actions sit above it */}
                    <button
                      type="button"
                      onClick={() => setViewingId(c.id)}
                      title={c.name}
                      className="block max-w-full truncate text-left font-medium after:absolute after:inset-0"
                    >
                      {c.name}
                    </button>
                    <div className="mt-0.5 text-xs text-muted-foreground">{dialectLabel(c.dialect)}</div>
                    <div className="mt-1 sm:hidden"><ConnectionStatus status={c.status} /></div>
                  </td>
                  <td className="hidden max-w-56 px-4 py-3 md:table-cell">
                    <div translate="no" title={`${c.host}:${c.port}`} className="truncate font-mono text-xs text-muted-foreground">
                      {c.host}:{c.port}
                    </div>
                  </td>
                  <td className="hidden max-w-40 px-4 py-3 lg:table-cell">
                    <div translate="no" title={c.database} className="truncate font-mono text-xs text-muted-foreground">{c.database}</div>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell"><ConnectionStatus status={c.status} /></td>
                  <td className="w-14 py-3 pr-3">
                    <div className="relative z-10 flex justify-end">
                      <MoreMenu label={`Actions for ${c.name}`}>
                        <DropdownMenuItem onSelect={() => setEditingId(c.id)}><Pencil aria-hidden="true" />Edit</DropdownMenuItem>
                        <DropdownMenuItem asChild>
                          <Link href={`/sql?connectionId=${c.id}`}><Terminal aria-hidden="true" />Open in SQL editor</Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(c)}><Trash2 aria-hidden="true" />Delete</DropdownMenuItem>
                      </MoreMenu>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={current} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />

      {editing && (
        <ConnectionForm key={editing.id} edit={editing} open onOpenChange={(o) => !o && setEditingId(null)} trigger={null} />
      )}

      {viewing && (
        <ConnectionDetailsDialog
          key={viewing.id}
          connection={viewing}
          onClose={() => setViewingId(null)}
          onEdit={() => { setEditingId(viewing.id); setViewingId(null); }}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "connection"}?`}
        description="Relatrix forgets this connection and its saved password. The database itself isn’t touched."
        confirmLabel="Delete connection"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={() => void onDelete()}
      />
    </div>
  );
}
