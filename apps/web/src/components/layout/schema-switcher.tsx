"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronsUpDown, Layers, Plus } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { CreateSchemaDialog, useSchemasList } from "@/features/schemas";
import { cn, plural } from "@/lib/utils";

/** From this many schemas on, finding one by eye takes longer than typing. */
const SEARCH_FROM = 8;
const ROW = "flex min-h-9 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors hover:bg-accent focus-visible:bg-accent pointer-coarse:min-h-11";

/** The name of the open schema, which opens another one without leaving the editor first. */
export function SchemaSwitcher({ name }: { name: string }): React.ReactElement {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const schemas = useSchemasList();
  const all = schemas.data ?? [];
  const query = search.trim().toLowerCase();
  const shown = all.filter((s) => s.name.toLowerCase().includes(query));
  const change = (on: boolean): void => { setOpen(on); setSearch(""); };

  return (
    <>
      <Popover.Root open={open} onOpenChange={change}>
        <Popover.Trigger asChild>
          <Button variant="ghost" aria-label={`${name}. Switch schema`} className="-ml-1.5 min-w-0 px-1.5 text-[13px]">
            <span translate="no" className="truncate">{name}</span>
            <ChevronsUpDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label="Schemas"
            align="start"
            sideOffset={6}
            collisionPadding={8}
            className="z-50 flex max-h-(--radix-popover-content-available-height) w-72 flex-col rounded-lg bg-popover text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none duration-100 data-open:animate-in data-open:fade-in-0"
          >
            {all.length >= SEARCH_FROM && (
              <div className="p-2 pb-0"><SearchInput label="Find a schema" value={search} onValueChange={setSearch} placeholder="Find a schema…" /></div>
            )}
            <ul className="max-h-72 min-h-0 overflow-y-auto overscroll-contain p-1.5">
              {schemas.isPending ? (
                <li role="status" className="px-2.5 py-2 text-xs text-muted-foreground">Loading schemas…</li>
              ) : schemas.isError ? (
                <li><button type="button" onClick={() => void schemas.refetch()} className={cn(ROW, "w-full text-left")}>Couldn’t load schemas. Try again</button></li>
              ) : shown.length === 0 ? (
                <li className="px-2.5 py-2 text-xs text-pretty text-muted-foreground">{query ? "No schema has that in its name." : "No schemas yet. A schema is the plan of a database: its tables and how they connect."}</li>
              ) : (
                shown.map((s) => {
                  const here = pathname.startsWith(`/schemas/${s.id}`);
                  return (
                    <li key={s.id}>
                      <Link href={`/schemas/${s.id}`} onClick={() => change(false)} aria-current={here ? "page" : undefined} className={cn(ROW, "justify-between", here && "bg-primary/15")}>
                        <span translate="no" className="truncate font-mono text-xs">{s.name}</span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{plural(s.tableCount, "table")}</span>
                      </Link>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="border-t border-border p-1.5">
              <button type="button" onClick={() => { change(false); setCreating(true); }} className={cn(ROW, "w-full text-left")}>
                <Plus className="size-4 text-muted-foreground" aria-hidden="true" />New schema
              </button>
              <Link href="/schemas" onClick={() => change(false)} className={ROW}>
                <Layers className="size-4 text-muted-foreground" aria-hidden="true" />All schemas
              </Link>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {/* Outside the list: it stays when the list closes */}
      <CreateSchemaDialog open={creating} onOpenChange={setCreating} trigger={null} />
    </>
  );
}
