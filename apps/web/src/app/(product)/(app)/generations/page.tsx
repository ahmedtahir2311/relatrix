"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Loader2, SearchX, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { PageHeader } from "@/components/layout/page-header";
import {
  FormatLabel,
  GenerationPanel,
  JobStatusBadge,
  saveJobExport,
  useGenerationsList,
} from "@/features/generation";
import { useSchema, useSchemasList } from "@/features/schemas";
import { cn, formatNumber, formatRelative, plural } from "@/lib/utils";
import type { GenerationJob, SchemaSummary } from "@relatrix/contracts";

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

  const slice = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  return (
    <ErrorBoundary>
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
          <PageHeader
            title="Generations"
            info="generation"
            description="All data generation jobs across your schemas."
            action={
              <Button size="lg" onClick={() => setModalOpen(true)}>
                <Sparkles aria-hidden="true" />
                New generation
              </Button>
            }
          />

          {jobs.isPending ? (
            <div role="status" aria-label="Loading generations" className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-panel" />
              ))}
            </div>
          ) : jobs.isError ? (
            <ErrorState
              title="Couldn’t load your generations"
              error={jobs.error}
              onRetry={() => void jobs.refetch()}
              retrying={jobs.isFetching}
            />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="No generation jobs yet"
              description="Pick a schema and Relatrix fills every table with data that respects its relationships."
              action={<Button size="sm" onClick={() => setModalOpen(true)}>New generation</Button>}
            />
          ) : (
            <>
              <SearchInput
                label="Search generations"
                value={search}
                onValueChange={(value) => { setSearch(value); setPage(0); }}
                placeholder="Search by schema, format, status, or job ID…"
              />
              {filtered.length === 0 ? (
                <EmptyState
                  icon={SearchX}
                  title={`No jobs match “${search.trim()}”`}
                  description="Try a schema name, a format like CSV, or a status like failed."
                  action={<Button size="sm" variant="outline" onClick={() => setSearch("")}>Clear search</Button>}
                />
              ) : (
                <JobTable jobs={slice} />
              )}
              <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
            </>
          )}
        </div>
      </div>

      <NewGenerationModal open={modalOpen} onOpenChange={setModalOpen} />
    </ErrorBoundary>
  );
}

// ── Job table ─────────────────────────────────────────────────────────────────

const HEAD = "px-4 py-2.5 text-left text-xs font-medium text-muted-foreground";

function JobTable({ jobs }: { jobs: GenerationJob[] }): React.ReactElement {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-[13px]">
        <thead className="border-b border-border bg-panel-2">
          <tr>
            <th scope="col" className={HEAD}>Schema</th>
            <th scope="col" className={cn(HEAD, "hidden md:table-cell")}>Format</th>
            <th scope="col" className={cn(HEAD, "hidden text-right sm:table-cell")}>Rows</th>
            <th scope="col" className={HEAD}>Status</th>
            <th scope="col" className={cn(HEAD, "hidden lg:table-cell")}>Started</th>
            <th scope="col" className={HEAD}><span className="sr-only">Download</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function JobRow({ job }: { job: GenerationJob }): React.ReactElement {
  const started = job.startedAt ?? job.createdAt;
  const partial = job.rowsEstimated > 0 && job.rowsGenerated < job.rowsEstimated;
  const [downloading, setDownloading] = useState(false);

  const onDownload = async (fileName: string): Promise<void> => {
    setDownloading(true);
    try {
      // Fetched with the session token: a plain link to the API would send
      // none and get 401
      await saveJobExport(job.id, fileName);
    } catch (err) {
      toast.error("Download failed", { description: (err as Error).message });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <tr className="relative bg-panel transition-colors hover:bg-panel-2">
      <td className="max-w-0 min-w-32 px-4 py-3 sm:w-[34%]">
        {/* The link covers the row; the download button sits above it */}
        <Link
          href={`/generations/progress?jobId=${job.id}`}
          translate="no"
          title={job.schemaName}
          className="block truncate font-mono font-medium after:absolute after:inset-0 focus-visible:after:rounded-sm"
        >
          {job.schemaName}
        </Link>
        <div className="mt-0.5 truncate text-xs text-muted-foreground lg:hidden">{formatRelative(started)}</div>
        <div className="mt-0.5 hidden truncate font-mono text-xs text-muted-foreground lg:block">{job.id.slice(0, 8)}</div>
      </td>
      <td className="hidden px-4 py-3 md:table-cell"><FormatLabel format={job.config.exportFormat} /></td>
      <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
        {formatNumber(job.rowsGenerated)}
        {partial && <div className="text-xs text-muted-foreground">of {formatNumber(job.rowsEstimated)}</div>}
      </td>
      <td className="px-4 py-3"><JobStatusBadge status={job.status} /></td>
      <td className="hidden px-4 py-3 whitespace-nowrap text-muted-foreground lg:table-cell">
        <time dateTime={started} title={new Date(started).toLocaleString()}>{formatRelative(started)}</time>
      </td>
      <td className="w-12 py-3 pr-3 text-right">
        {job.exportInfo && (
          <TooltipIconButton
            icon={downloading ? <Loader2 className="animate-spin" /> : <Download />}
            label={`Download ${job.exportInfo.fileName}`}
            side="left"
            className="relative z-10"
            disabled={downloading}
            onClick={() => void onDownload(job.exportInfo!.fileName)}
          />
        )}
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
      <DialogContent className={cn("gap-0 overflow-hidden p-0", selectedSchemaId ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle className="text-base">
            New generation
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {selectedSchemaId ? "Set the rows and format for this run." : "Choose the schema to generate data for."}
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
        <SearchInput label="Search schemas" value={q} onValueChange={setQ} placeholder="Search schemas…" autoFocus />
      </div>
      <div className="max-h-80 overflow-y-auto p-2">
        {loading ? (
          <div className="flex h-24 items-center justify-center">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : !filtered.length ? (
          <div className="flex h-24 items-center justify-center px-6 text-center text-sm text-muted-foreground">
            {q ? "No schemas match your search." : "No schemas yet. Create one on the Schemas page first."}
          </div>
        ) : (
          filtered.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onSelect(s.id)}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition hover:bg-panel-2"
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-sm font-medium">{s.name}</div>
                {s.description && (
                  <div className="truncate text-xs text-muted-foreground">{s.description}</div>
                )}
                <div className="mt-0.5 text-xs text-muted-foreground">{plural(s.tableCount, "table")}</div>
              </div>
              <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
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

  if (schema.isError) {
    return (
      <ErrorState
        title="Couldn’t load this schema"
        error={schema.error}
        onRetry={() => void schema.refetch()}
        retrying={schema.isFetching}
        className="m-4"
      />
    );
  }

  if (!schema.data) {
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
          className="flex items-center gap-1 rounded-sm text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Back
        </button>
        <span className="truncate font-mono text-xs font-medium">{schema.data.name}</span>
      </div>
      <div className="max-h-[70dvh] overflow-y-auto px-6 py-5">
        <GenerationPanel schema={schema.data} onJobStarted={onDone} />
      </div>
    </div>
  );
}
