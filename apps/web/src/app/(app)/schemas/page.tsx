"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Database, Search, Table2, Trash2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CreateSchemaDialog } from "@/features/schemas/components/create-schema-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useDeleteSchema, useSchemasList } from "@/features/schemas/hooks/use-schemas";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";

export default function SchemasPage(): React.ReactElement {
  const [search, setSearch] = useState("");
  const schemas = useSchemasList(search);
  const remove = useDeleteSchema();

  useKeyboardShortcuts([
    {
      combo: "mod+n",
      handler: () => {
        const trigger = document.querySelector<HTMLButtonElement>(
          'button[aria-haspopup="dialog"]',
        );
        trigger?.click();
      },
    },
  ]);

  const onDelete = async (id: string, name: string): Promise<void> => {
    if (!confirm(`Delete schema "${name}"? This cannot be undone.`)) return;
    try {
      await remove.mutateAsync(id);
      toast.success(`Deleted ${name}`);
    } catch (err) {
      toast.error("Could not delete", {
        description: String((err as Error).message ?? err),
      });
    }
  };

  return (
    <div className='flex-1 overflow-y-auto'>
      <div className='mx-auto max-w-6xl space-y-6 p-8'>
        <div className='flex items-end justify-between'>
          <div>
            <h1 className='text-2xl font-semibold tracking-tight'>Schemas</h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              Visually model relational schemas, then generate
              referentially-correct datasets at scale.
            </p>
          </div>
          <CreateSchemaDialog />
        </div>

        <div className='relative'>
          <Search className='absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground' />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Search schemas…'
            className='pl-9'
          />
        </div>

        <div className='grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'>
          {schemas.isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className='h-36 animate-pulse rounded-lg bg-muted/40'
                />
              ))
            : schemas.data?.map((s) => (
                <div key={s.id} className='group relative'>
                  <Link href={`/schemas/${s.id}`}>
                    <Card className='h-full cursor-pointer p-5 transition hover:border-primary/60 hover:bg-panel-2'>
                      <div className='mb-3 flex items-start justify-between'>
                        <div className='flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-primary/20 to-accent-2/20'>
                          <Database className='h-4 w-4 text-primary' />
                        </div>
                        <ArrowRight className='h-3.5 w-3.5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground' />
                      </div>
                      <div className='font-mono text-sm font-semibold'>
                        {s.name}
                      </div>
                      <p className='mt-1 line-clamp-2 text-xs text-muted-foreground'>
                        {s.description ?? "No description"}
                      </p>
                      <div className='mt-4 flex items-center gap-2 text-[10px] text-muted-foreground'>
                        <Badge variant='secondary' className='text-[10px]'>
                          <Table2 className='mr-1 h-2.5 w-2.5' />
                          {s.tableCount} tables
                        </Badge>
                        <Badge variant='secondary' className='text-[10px]'>
                          {s.relationshipCount} rels
                        </Badge>
                        <span className='ml-auto'>
                          Updated{" "}
                          {formatDistanceToNow(new Date(s.updatedAt), {
                            addSuffix: true,
                          })}
                        </span>
                      </div>
                    </Card>
                  </Link>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type='button'
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void onDelete(s.id, s.name);
                        }}
                        className='absolute right-3 top-3 hidden rounded-md border border-border bg-panel/80 p-1.5 text-muted-foreground hover:text-danger group-hover:block'
                        aria-label={`Delete ${s.name}`}
                      >
                        <Trash2 className='h-3.5 w-3.5' />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side='left'>Delete schema</TooltipContent>
                  </Tooltip>
                </div>
              ))}
        </div>

        {!schemas.isLoading && schemas.data?.length === 0 && (
          <EmptyState
            icon={Database}
            title='No schemas yet'
            description='Create your first schema to start modeling tables and relationships.'
            action={<CreateSchemaDialog />}
          />
        )}
      </div>
    </div>
  );
}
