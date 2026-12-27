"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Database, FileCode2, FileJson, FileSpreadsheet, Play, ScrollText, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { InfoTip } from "@/components/ui/info-tip";
import type { Term } from "@/lib/glossary";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DIALECTS, useConnectionsList } from "@/features/connections";
import {
  useEstimateGeneration,
  useStartGeneration,
} from "../hooks/use-generations";
import { useGenerationStore } from "../stores/generation.store";
import { DEFAULT_BATCH_SIZE, DEFAULT_SEED } from "../lib/constants";
import { formatBytes, formatDuration, formatNumber } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { RowCountWarnings } from "./row-count-warnings";
import { DataKindPicker, kindOf, type DataKind } from "./data-kind-picker";
import { FactsEditor } from "./facts-editor";
import { RecipeDialog } from "./recipe-dialog";
import { isComplete, type FactDraft } from "../lib/facts";
import { EstimateDialog } from "./estimate-dialog";
import { GENERATION_LOCALES, MAX_ROWS_PER_JOB, MAX_ROWS_PER_TABLE } from "@relatrix/contracts";
import type {
  DbDialect,
  ExportFormat,
  GenerationEstimate,
  GenerationLocale,
  Schema,
  StartGenerationRequest,
} from "@relatrix/contracts";

interface Props {
  schema: Schema;
  onJobStarted?: () => void;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string; icon: React.ReactNode }> = [
  { id: "SQL", label: "SQL dump", desc: "INSERT statements", icon: <FileCode2 className="h-4 w-4" /> },
  { id: "CSV", label: "CSV", desc: "One file per table, zipped", icon: <FileSpreadsheet className="h-4 w-4" /> },
  { id: "JSON", label: "JSON", desc: "All rows in one file", icon: <FileJson className="h-4 w-4" /> },
  { id: "DIRECT_SEED", label: "Direct seed", desc: "Insert into your database", icon: <Database className="h-4 w-4" /> },
];

export function GenerationPanel({ schema, onJobStarted }: Props): React.ReactElement {
  const router = useRouter();

  const rowCounts = useGenerationStore((s) => s.tableRowCounts);
  const setRowCount = useGenerationStore((s) => s.setTableRowCount);

  const saved = useGenerationStore((s) => s.preset);
  const preset = saved?.schemaId === schema.id ? saved.recipe : undefined;

  const [seed, setSeed] = useState(preset?.seed ?? DEFAULT_SEED);
  const [batchSize, setBatchSize] = useState(DEFAULT_BATCH_SIZE);
  const [kind, setKind] = useState<DataKind>(() => kindOf(preset));
  const [facts, setFacts] = useState<FactDraft[]>(() => preset?.facts ?? []);
  const [difficult, setDifficult] = useState(preset?.difficult || 10);
  const [locale, setLocale] = useState<GenerationLocale>(preset?.locale ?? "en");
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [dialect, setDialect] = useState<DbDialect>("postgresql");
  const [format, setFormat] = useState<ExportFormat>("SQL");
  const [connectionId, setConnectionId] = useState<string | undefined>();
  const [estimate, setEstimate] = useState<GenerationEstimate | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [connError, setConnError] = useState<string | null>(null);

  const connections = useConnectionsList();
  const estimateMut = useEstimateGeneration();
  const startMut = useStartGeneration();

  const tableRowCounts: Record<string, number> = Object.fromEntries(
    schema.tables.map((t) => [t.id, Math.min(rowCounts[t.id] ?? 100, MAX_ROWS_PER_TABLE)]),
  );

  const totalRows = Object.values(tableRowCounts).reduce((a, b) => a + b, 0);
  const tooMany = totalRows > MAX_ROWS_PER_JOB;

  // A fact that is still missing a choice waits for it
  const finished = facts.filter(isComplete);
  const config: StartGenerationRequest = {
    schemaId: schema.id,
    tableRowCounts,
    seed,
    batchSize,
    locale,
    realistic: kind !== "plain",
    difficult: kind === "difficult" ? difficult : 0,
    facts: kind === "facts" ? finished : [],
    // Made for the day of the recipe, so that it gives the recipe's rows
    today: preset?.today,
    exportFormat: format,
    dialect,
    connectionId: format === "DIRECT_SEED" ? connectionId : undefined,
  };

  const onEstimate = async (): Promise<void> => {
    try {
      const data = await estimateMut.mutateAsync(config);
      setEstimate(data);
    } catch (err) {
      toast.error("Estimate failed", { description: String((err as Error).message ?? err) });
    }
  };

  const validateForm = (): boolean => {
    let ok = true;
    if (kind === "facts" && finished.length < Math.max(1, facts.length)) {
      toast.error(facts.length === 0 ? "Add a fact first" : "Finish or remove the facts that miss a choice");
      ok = false;
    }
    if (tooMany) {
      toast.error(`One job can make ${formatNumber(MAX_ROWS_PER_JOB)} rows for all tables together`, { description: "Ask for fewer rows, or fill the tables in several jobs." });
      ok = false;
    }
    if (batchSize < 1 || batchSize > MAX_ROWS_PER_TABLE) {
      setAdvancedOpen(true);
      setBatchError(`Batch size must be between 1 and ${formatNumber(MAX_ROWS_PER_TABLE)}`);
      ok = false;
    }
    if (format === "DIRECT_SEED" && !connectionId) {
      setConnError("Select a connection to seed");
      ok = false;
    }
    return ok;
  };

  const onConfirmStart = async (): Promise<void> => {
    if (!validateForm()) return;
    try {
      const job = await startMut.mutateAsync(config);
      toast.success("Generation queued", { description: `Job ${job.id}` });
      setConfirmOpen(false);
      onJobStarted?.();
      router.push(`/generations/progress?schemaId=${schema.id}&jobId=${job.id}`);
    } catch (err) {
      toast.error("Could not start generation", { description: String((err as Error).message ?? err) });
    }
  };

  const onClickGenerate = async (): Promise<void> => {
    if (!validateForm()) return;
    try {
      const data = await estimateMut.mutateAsync(config);
      setEstimate(data);
      setConfirmOpen(true);
    } catch (err) {
      toast.error("Estimate failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Per-table row counts */}
      <Section title="Rows per table" info="rowsPerTable">
        {schema.tables.length === 0 ? (
          <p className="text-xs text-muted-foreground">No tables defined yet.</p>
        ) : (
          <div className="space-y-1.5">
            {schema.tables.map((t) => (
              <div key={t.id} data-table={t.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
                  {t.name}
                </span>
                <NumberInput
                  aria-label={`Rows for ${t.name}`}
                  min={1}
                  max={MAX_ROWS_PER_TABLE}
                  value={tableRowCounts[t.id]}
                  onCommit={(n) => setRowCount(t.id, n)}
                  className="w-28 text-right tabular-nums"
                />
              </div>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2">
              <span className="text-xs font-medium text-muted-foreground">Total</span>
              <span className={cn("font-mono text-xs font-semibold", tooMany && "text-destructive")}>{formatNumber(totalRows)} rows</span>
            </div>
            {tooMany && (
              <p role="alert" className="text-xs text-destructive">One job can make {formatNumber(MAX_ROWS_PER_JOB)} rows for all tables together.</p>
            )}
          </div>
        )}
      </Section>

      <Section title="Kind of data" info="dataKind">
        <DataKindPicker value={kind} onChange={(next) => { setKind(next); setEstimate(null); }} />
        {kind === "facts" && <FactsEditor schema={schema} facts={facts} onChange={(next) => { setFacts(next); setEstimate(null); }} />}
        {kind === "difficult" && (
          <Field label="Share of difficult rows, in percent" hint="The job says which rows test what, and tries rows your database must refuse." className="mt-4">
            <NumberInput min={1} max={100} value={difficult} onCommit={setDifficult} className="tabular-nums" />
          </Field>
        )}
      </Section>

      {/* Export format */}
      <Section title="Export format" info="exportFormat">
        <div role="group" aria-label="Export format" className="grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={format === f.id}
              onClick={() => setFormat(f.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                format === f.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
              )}
            >
              <span className={format === f.id ? "text-brand" : "text-muted-foreground"}>
                {f.icon}
              </span>
              <span className="text-xs font-medium">{f.label}</span>
              <span className="text-xs text-muted-foreground">{f.desc}</span>
            </button>
          ))}
        </div>

        {format === "SQL" && (
          <Field label="Database" className="mt-4">
            <Select value={dialect} onValueChange={(v) => setDialect(v as DbDialect)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIALECTS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}

        {format === "DIRECT_SEED" && (
          <>
          <Field label="Target connection" error={connError} className="mt-4">
            <Select value={connectionId} onValueChange={(v) => { setConnectionId(v); setConnError(null); }}>
              <SelectTrigger className="w-full min-w-0">
                <SelectValue placeholder={connections.data?.length === 0 ? "No saved connections" : "Select a saved connection"} />
              </SelectTrigger>
              <SelectContent position="popper">
                {connections.data?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} · {c.host}:{c.port}/{c.database}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {connections.data?.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Add one on the <Link href="/connections" className="text-brand underline underline-offset-4">Connections page</Link> first.
            </p>
          )}
          </>
        )}
      </Section>

      {/* Estimate results */}
      {estimate && (
        <Section title="Estimate">
          <div className="rounded-md border border-border bg-panel-2 p-3">
            <div className="grid grid-cols-3 gap-3 text-[11px]">
              <Stat label="Total rows" value={formatNumber(estimate.totalRows)} highlight />
              <Stat label="Est. time" value={formatDuration(estimate.estimatedDurationMs)} />
              <Stat label="Est. size" value={formatBytes(estimate.estimatedSizeBytes)} />
            </div>
            <div className="mt-3 space-y-1">
              {schema.tables.map((t) => (
                <div key={t.id} className="flex justify-between text-[11px]">
                  <span className="font-mono text-muted-foreground">{t.name}</span>
                  <span className="font-mono">{formatNumber(estimate.perTable[t.id] ?? 0)}</span>
                </div>
              ))}
            </div>
            <RowCountWarnings warnings={estimate.warnings} />
          </div>
        </Section>
      )}

      {/* Advanced settings */}
      <div>
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((o) => !o)}
          className="flex items-center gap-1.5 text-xs font-medium text-foreground transition-colors hover:text-brand"
        >
          {advancedOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          Advanced
        </button>

        {advancedOpen && (
          <div className="mt-3 space-y-3">
            <Field
              label="Reproducibility seed"
              info="seed"
              hint="The same seed gives the same data every run"
            >
              <Input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 0)}
                className="tabular-nums"
              />
            </Field>
            <Field
              label="Batch size"
              info="batchSize"
              hint="Rows inserted per database transaction"
              error={batchError}
            >
              <Input
                type="number"
                value={batchSize}
                onChange={(e) => { setBatchSize(Number(e.target.value) || 0); setBatchError(null); }}
                className="tabular-nums"
              />
            </Field>
            <Field label="Language" hint="For names, addresses and similar text">
              <Select value={locale} onValueChange={(v) => setLocale(v as GenerationLocale)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(GENERATION_LOCALES).map(([code, label]) => (
                    <SelectItem key={code} value={code}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={onEstimate}
          disabled={estimateMut.isPending || schema.tables.length === 0}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {estimateMut.isPending ? "Estimating…" : "Estimate"}
        </Button>
        <Button
          id="trigger-generate"
          className="flex-1"
          onClick={onClickGenerate}
          disabled={
            estimateMut.isPending ||
            startMut.isPending ||
            schema.tables.length === 0
          }
        >
          <Play className="h-3.5 w-3.5" />
          Generate
        </Button>
      </div>

      <Button variant="outline" className="w-full" onClick={() => setRecipeOpen(true)} disabled={schema.tables.length === 0}>
        <ScrollText className="h-3.5 w-3.5" />
        Save as a recipe
      </Button>
      <RecipeDialog open={recipeOpen} onOpenChange={setRecipeOpen} schema={schema} settings={config} />

      <EstimateDialog
        open={confirmOpen}
        schema={schema}
        estimate={estimate}
        onConfirm={onConfirmStart}
        onCancel={() => setConfirmOpen(false)}
        pending={startMut.isPending}
      />
    </div>
  );
}

function Section({ title, info, children }: { title: string; info?: Term; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <div className="mb-2 flex items-center gap-1">
        <h3 className="text-[13px] font-medium">{title}</h3>
        {info && <InfoTip term={info} className="-my-1" />}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }): React.ReactElement {
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn("font-mono text-sm", highlight ? "text-brand" : "text-foreground")}>{value}</div>
    </div>
  );
}
