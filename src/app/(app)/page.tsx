"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Database, Search, Table2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CreateSchemaDialog } from "@/components/schema/create-schema-dialog";
import { useSchemasList } from "@/hooks/queries/use-schemas";
import { useGenerationsList } from "@/hooks/queries/use-generations";
import { formatNumber } from "@/lib/utils";

export default function DashboardPage(): React.ReactElement {
  const [search, setSearch] = useState("");
  const schemas = useSchemasList(search);
  const jobs = useGenerationsList();

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 p-8">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Schemas</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Visually model relational schemas, then generate referentially-correct datasets at scale.
            </p>
          </div>
          <CreateSchemaDialog />
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search schemas…"
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {schemas.isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-36 animate-pulse rounded-lg bg-muted/40" />
              ))
            : schemas.data?.map((s) => (
                <Link key={s.id} href={`/schemas/${s.id}`}>
                  <Card className="group h-full cursor-pointer p-5 transition hover:border-primary/60 hover:bg-panel-2">
                    <div className="mb-3 flex items-start justify-between">
                      <div className="flex h-9 w-9 items-center justify-center rounded-md bg-gradient-to-br from-primary/20 to-accent-2/20">
                        <Database className="h-4 w-4 text-primary" />
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </div>
                    <div className="font-mono text-sm font-semibold">{s.name}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {s.description ?? "No description"}
                    </p>
                    <div className="mt-4 flex items-center gap-2 text-[10px] text-muted-foreground">
                      <Badge variant="secondary" className="text-[10px]">
                        <Table2 className="mr-1 h-2.5 w-2.5" />
                        {s.tableCount} tables
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {s.relationshipCount} rels
                      </Badge>
                      <span className="ml-auto">
                        Updated {formatDistanceToNow(new Date(s.updatedAt), { addSuffix: true })}
                      </span>
                    </div>
                  </Card>
                </Link>
              ))}
        </div>

        {!schemas.isLoading && schemas.data?.length === 0 && (
          <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
            <Database className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">No schemas yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Create your first schema to start modeling tables and relationships.
              </p>
            </div>
            <CreateSchemaDialog />
          </Card>
        )}

        <div className="pt-4">
          <h2 className="mb-3 text-sm font-semibold">Recent Generations</h2>
          {jobs.isLoading ? (
            <div className="space-y-2">
              {[0, 1].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-md bg-muted/40" />
              ))}
            </div>
          ) : jobs.data?.length === 0 ? (
            <p className="text-xs text-muted-foreground">No generations yet.</p>
          ) : (
            <div className="space-y-2">
              {jobs.data?.map((j) => (
                <Link key={j.id} href={`/schemas/${j.schemaId}/generate?jobId=${j.id}`}>
                  <Card className="flex items-center justify-between p-3 transition hover:border-primary/60">
                    <div className="flex items-center gap-3">
                      <Badge
                        className={
                          j.status === "completed"
                            ? "bg-success/20 text-success"
                            : j.status === "failed"
                              ? "bg-danger/20 text-danger"
                              : "bg-secondary"
                        }
                      >
                        {j.status}
                      </Badge>
                      <div>
                        <div className="font-mono text-xs">{j.schemaName}</div>
                        <div className="text-[10px] text-muted-foreground">
                          {j.config.exportFormat} · seed {j.config.seed} ·{" "}
                          {formatDistanceToNow(new Date(j.createdAt), { addSuffix: true })}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-muted-foreground">
                      {formatNumber(j.rowsGenerated)} rows
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
