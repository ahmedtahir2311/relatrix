"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Database, FileCode2, FileJson, FileSpreadsheet, Play, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConnectionsList } from "@/hooks/queries/use-connections";
import {
  useEstimateGeneration,
  useStartGeneration,
} from "@/hooks/queries/use-generations";
import { DEFAULT_BATCH_SIZE, DEFAULT_LOCALES, DEFAULT_SEED, MAX_PRIMARY_ROW_COUNT } from "@/lib/constants";
import { formatBytes, formatDuration, formatNumber } from "@/lib/utils";
import type { ExportFormat, GenerationConfig, GenerationEstimate } from "@/types/generation.types";
import type { Schema } from "@/types/schema.types";
import { cn } from "@/lib/utils";
import { EstimateDialog } from "./estimate-dialog";

interface Props {
  schema: Schema;
}

const FORMATS: Array<{ id: ExportFormat; label: string; desc: string; icon: React.ReactNode }> = [
  { id: "SQL", label: "SQL Dump", desc: "PostgreSQL INSERT statements", icon: <FileCode2 className="h-4 w-4" /> },
  { id: "CSV", label: "CSV", desc: "One file per table", icon: <FileSpreadsheet className="h-4 w-4" /> },
  { id: "JSON", label: "JSON", desc: "Full schema + data", icon: <FileJson className="h-4 w-4" /> },
  { id: "DIRECT_SEED", label: "Direct Seed", desc: "Stream into PostgreSQL", icon: <Database className="h-4 w-4" /> },
];

export function GenerationPanel({ schema }: Props): React.ReactElement {
  const router = useRouter();
  const [primaryRowCount, setPrimaryRowCount] = useState(100_000);
  const [seed, setSeed] = useState(DEFAULT_SEED);
  const [batchSize, setBatchSize] = useState(DEFAULT_BATCH_SIZE);
  const [locale, setLocale] = useState("en_US");
  const [format, setFormat] = useState<ExportFormat>("SQL");
  const [connectionId, setConnectionId] = useState<string | undefined>();
  const [estimate, setEstimate] = useState<GenerationEstimate | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const connections = useConnectionsList();
  const estimateMut = useEstimateGeneration();
  const startMut = useStartGeneration();

  const config: GenerationConfig = {
    schemaId: schema.id,
    primaryRowCount,
    seed,
    batchSize,
    locale,
    exportFormat: format,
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

  const onConfirmStart = async (): Promise<void> => {
    if (format === "DIRECT_SEED" && !connectionId) {
      toast.error("Pick a connection for Direct Seed");
      return;
    }
    try {
      const job = await startMut.mutateAsync(config);
      toast.success("Generation queued", { description: `Job ${job.id}` });
      setConfirmOpen(false);
      router.push(`/schemas/${schema.id}/generate?jobId=${job.id}`);
    } catch (err) {
      toast.error("Could not start generation", { description: String((err as Error).message ?? err) });
    }
  };

  const onClickGenerate = async (): Promise<void> => {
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
      <Section title="Run Configuration">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Primary Row Count" hint={`max ${formatNumber(MAX_PRIMARY_ROW_COUNT)}`}>
            <Input
              type="number"
              value={primaryRowCount}
              onChange={(e) => setPrimaryRowCount(Number(e.target.value) || 0)}
              className="font-mono"
            />
          </Field>
          <Field label="Random Seed">
            <Input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 0)}
              className="font-mono"
            />
          </Field>
          <Field label="Batch Size">
            <Input
              type="number"
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value) || 0)}
              className="font-mono"
            />
          </Field>
          <Field label="Locale">
            <Select value={locale} onValueChange={setLocale}>
              <SelectTrigger className="font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DEFAULT_LOCALES.map((l) => (
                  <SelectItem key={l} value={l} className="font-mono">
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </Section>

      <Section title="Export Format">
        <div className="grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                format === f.id ? "border-primary bg-primary/10" : "border-border bg-panel-2 hover:bg-panel-3",
              )}
            >
              <span className={format === f.id ? "text-primary" : "text-muted-foreground"}>
                {f.icon}
              </span>
              <span className="text-xs font-medium">{f.label}</span>
              <span className="text-[10px] text-muted-foreground">{f.desc}</span>
            </button>
          ))}
        </div>

        {format === "DIRECT_SEED" && (
          <div className="mt-3">
            <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Target Connection
            </Label>
            <Select value={connectionId} onValueChange={setConnectionId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select a saved connection" />
              </SelectTrigger>
              <SelectContent>
                {connections.data?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} · {c.host}:{c.port}/{c.database}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </Section>

      {estimate && (
        <Section title="Estimate">
          <div className="rounded-md border border-border bg-panel-2 p-3">
            <div className="grid grid-cols-3 gap-3 text-[11px]">
              <Stat label="Total Rows" value={formatNumber(estimate.totalRows)} highlight />
              <Stat label="Est. Duration" value={formatDuration(estimate.estimatedDurationMs)} />
              <Stat label="Est. Size" value={formatBytes(estimate.estimatedSizeBytes)} />
            </div>
            <div className="mt-3 space-y-1">
              {schema.tables.map((t) => (
                <div key={t.id} className="flex justify-between text-[10px]">
                  <span className="font-mono text-muted-foreground">{t.name}</span>
                  <span className="font-mono">{formatNumber(estimate.perTable[t.id] ?? 0)}</span>
                </div>
              ))}
            </div>
          </div>
        </Section>
      )}

      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={onEstimate}
          disabled={estimateMut.isPending}
        >
          <Sparkles className="mr-2 h-3.5 w-3.5" />
          {estimateMut.isPending ? "Estimating…" : "Estimate"}
        </Button>
        <Button
          id="trigger-generate"
          className="flex-1"
          onClick={onClickGenerate}
          disabled={
            estimateMut.isPending || startMut.isPending || (format === "DIRECT_SEED" && !connectionId)
          }
        >
          <Play className="mr-2 h-3.5 w-3.5" />
          Generate
        </Button>
      </div>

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

function Section({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">
          {label}
        </Label>
        {hint && <span className="text-[9px] text-muted-foreground">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }): React.ReactElement {
  return (
    <div>
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className={cn("font-mono text-sm", highlight ? "text-primary" : "text-foreground")}>{value}</div>
    </div>
  );
}
