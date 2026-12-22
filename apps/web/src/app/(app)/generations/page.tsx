"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Play,
  Search,
  Sparkles,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { GenerationPanel, saveJobExport, useGenerationsList } from "@/features/generation";
import { toast } from "sonner";
import { useSchema, useSchemasList } from "@/features/schemas";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/utils";
import type {
  GenerationJob,
  GenerationJobStatus,
  SchemaSummary,
} from "@relatrix/contracts";

const PAGE_SIZE = 10;

export default function GenerationsPage(): React.ReactElement {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  const jobs = useGenerationsList();
  const rows = useMemo(() => jobs.data ?? [], [jobs.data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (j) =>
        j.schemaName.toLowerCase().includes(q) ||
        j.id.toLowerCase().includes(q) ||
        j.status.toLowerCase().includes(q) ||
        j.config.exportFormat.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const slice = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <ErrorBoundary>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl space-y-5 p-8">
          {/* Header */}
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Generations</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                All data generation jobs across your schemas.
              </p>
            </div>
            <Button onClick={() => setModalOpen(true)}>
              <Sparkles className="mr-2 h-3.5 w-3.5" />
              New Generation
            </Button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(0); }}
              placeholder="Search by schema, format, status, or job ID…"
              className="pl-9"
            />
          </div>

          {/* Table */}
          {jobs.isLoading ? (
            <div className="space-y-1 rounded-md border border-border">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse bg-muted/30" />
              ))}
            </div>
          ) : !rows.length ? (
            <Empty onNew={() => setModalOpen(true)} />
          ) : !filtered.length ? (
            <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
              No jobs match <span className="ml-1 font-mono">&ldquo;{search}&rdquo;</span>
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-md border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-panel-2">
                      {["Schema", "Format", "Rows", "Status", "Started", ""].map((h) => (
                        <th
                          key={h}
                          className={cn(
                            "px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground",
                            h === "" ? "text-right" : "text-left",
                          )}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {slice.map((job) => (
                      <JobRow key={job.id} job={job} />
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="px-2">{page + 1} / {totalPages}</span>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <NewGenerationModal open={modalOpen} onOpenChange={setModalOpen} />
    </ErrorBoundary>
  );
}

// ── Job row ───────────────────────────────────────────────────────────────────

function JobRow({ job }: { job: GenerationJob }): React.ReactElement {
  const href = `/generations/progress?schemaId=${job.schemaId}&jobId=${job.id}`;

  return (
    <tr className="bg-panel transition-colors hover:bg-panel-2">
      <td className="px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10">
            <Database className="h-3.5 w-3.5 text-primary" />
          </div>
          <div>
            <div className="font-medium leading-none">{job.schemaName}</div>
            <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
              {job.id.slice(0, 8)}…
            </div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <FormatBadge format={job.config.exportFormat} />
      </td>
      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
        {job.rowsEstimated ? formatNumber(job.rowsEstimated) : "—"}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={job.status} />
      </td>
      <td className="px-4 py-3 text-xs text-muted-foreground">
        {job.startedAt
          ? formatDistanceToNow(new Date(job.startedAt), { addSuffix: true })
          : formatDistanceToNow(new Date(job.createdAt), { addSuffix: true })}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex items-center justify-end gap-1">
          {job.exportInfo && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0"
              aria-label={`Download ${job.exportInfo.fileName}`}
              onClick={() => {
                // Fetched with the session token: a plain link to the API
                // would send none and get 401
                saveJobExport(job.id, job.exportInfo!.fileName).catch((err: Error) =>
                  toast.error("Download failed", { description: err.message }),
                );
              }}
            >
              <Download className="h-3.5 w-3.5" />
            </Button>
          )}
          {(job.status === "running" || job.status === "pending") && (
            <Link href={href}>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs">
                <Activity className="mr-1.5 h-3 w-3" />
                View
              </Button>
            </Link>
          )}
        </div>
      </td>
    </tr>
  );
}

// ── New Generation modal ──────────────────────────────────────────────────────

function NewGenerationModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}): React.ReactElement {
  const [selectedSchemaId, setSelectedSchemaId] = useState<string | null>(null);
  const schemas = useSchemasList();

  const reset = () => setSelectedSchemaId(null);

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent className={cn("overflow-hidden p-0 transition-all", selectedSchemaId ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            New Generation
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {selectedSchemaId ? "Configure your generation job." : "Select a schema to generate data for."}
          </DialogDescription>
        </DialogHeader>

        {!selectedSchemaId ? (
          <SchemaPicker
            schemas={schemas.data ?? []}
            loading={schemas.isLoading}
            onSelect={setSelectedSchemaId}
          />
        ) : (
          <ModalGenerationPanel
            schemaId={selectedSchemaId}
            onBack={reset}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SchemaPicker({
  schemas,
  loading,
  onSelect,
}: {
  schemas: SchemaSummary[];
  loading: boolean;
  onSelect: (id: string) => void;
}): React.ReactElement {
  const [q, setQ] = useState("");
  const filtered = schemas.filter((s) =>
    s.name.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search schemas…" className="pl-9" autoFocus />
        </div>
      </div>
      <div className="max-h-80 overflow-y-auto p-2">
        {loading ? (
          <div className="flex h-24 items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : !filtered.length ? (
          <div className="flex h-24 items-center justify-center text-sm text-muted-foreground">
            {q ? "No schemas match your search." : "No schemas yet."}
          </div>
        ) : (
          filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s.id)}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition hover:bg-panel-2"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10">
                <Database className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0">
                <div className="truncate font-mono text-sm font-medium">{s.name}</div>
                {s.description && (
                  <div className="truncate text-xs text-muted-foreground">{s.description}</div>
                )}
                <div className="text-[10px] text-muted-foreground/60">
                  {s.tableCount} {s.tableCount === 1 ? "table" : "tables"}
                </div>
              </div>
              <Play className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground/40" />
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function ModalGenerationPanel({
  schemaId,
  onBack,
  onDone,
}: {
  schemaId: string;
  onBack: () => void;
  onDone: () => void;
}): React.ReactElement {
  const schema = useSchema(schemaId);

  if (schema.isLoading || !schema.data) {
    return (
      <div className="flex h-48 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b border-border px-5 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 text-[11px] text-muted-foreground transition hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <span className="text-muted-foreground/40">·</span>
        <Database className="h-3 w-3 text-primary" />
        <span className="font-mono text-[11px] font-medium text-foreground">{schema.data.name}</span>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
        <GenerationPanel schema={schema.data} onJobStarted={onDone} />
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: GenerationJobStatus }): React.ReactElement {
  const map: Record<GenerationJobStatus, { label: string; className: string }> = {
    pending:   { label: "Pending",   className: "bg-muted/40 text-muted-foreground" },
    running:   { label: "Running",   className: "bg-blue-500/15 text-blue-400" },
    completed: { label: "Completed", className: "bg-emerald-500/15 text-emerald-400" },
    failed:    { label: "Failed",    className: "bg-danger/15 text-danger" },
    cancelled: { label: "Cancelled", className: "bg-muted/40 text-muted-foreground" },
  };
  const { label, className } = map[status] ?? map.pending;
  return <Badge className={cn("border-0 text-[10px]", className)}>{label}</Badge>;
}

function FormatBadge({ format }: { format: string }): React.ReactElement {
  const icons: Record<string, React.ReactNode> = {
    SQL:         <FileCode2 className="h-3 w-3" />,
    CSV:         <FileSpreadsheet className="h-3 w-3" />,
    JSON:        <FileJson className="h-3 w-3" />,
    DIRECT_SEED: <Database className="h-3 w-3" />,
  };
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
      {icons[format] ?? null}
      {format}
    </span>
  );
}

function Empty({ onNew }: { onNew: () => void }): React.ReactElement {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-md border border-border text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-panel-2">
        <Sparkles className="h-6 w-6 text-muted-foreground/40" />
      </div>
      <div>
        <p className="text-sm font-medium">No generation jobs yet</p>
        <p className="mt-1 text-xs text-muted-foreground">Run your first generation to see it here.</p>
      </div>
      <Button size="sm" onClick={onNew}>
        <Sparkles className="mr-2 h-3.5 w-3.5" />
        New Generation
      </Button>
    </div>
  );
}
