"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Settings2,
} from "lucide-react";
import { useSchemaStore } from "@/lib/store";
import { MOCK_PREVIEW_ROWS } from "@/lib/mock-data";
import type { ExportFormat } from "@/lib/types";

type Tab = "config" | "export" | "progress";

export function RightPanel(): React.ReactElement {
  const [tab, setTab] = useState<Tab>("config");
  const status = useSchemaStore((s) => s.progress.status);

  return (
    <aside className="flex w-96 shrink-0 flex-col border-l border-border bg-panel">
      <div className="flex shrink-0 border-b border-border">
        <TabButton active={tab === "config"} onClick={() => setTab("config")} icon={<Settings2 className="h-3.5 w-3.5" />} label="Config" />
        <TabButton active={tab === "export"} onClick={() => setTab("export")} icon={<Download className="h-3.5 w-3.5" />} label="Export" />
        <TabButton
          active={tab === "progress"}
          onClick={() => setTab("progress")}
          icon={
            status === "running" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
            ) : status === "complete" ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-success" />
            ) : (
              <Activity className="h-3.5 w-3.5" />
            )
          }
          label="Progress"
        />
      </div>
      <div className="flex-1 overflow-y-auto">
        {tab === "config" && <ConfigPanel />}
        {tab === "export" && <ExportPanel />}
        {tab === "progress" && <ProgressPanel />}
      </div>
    </aside>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex flex-1 items-center justify-center gap-1.5 border-b-2 px-3 py-3 text-xs font-medium transition",
        active
          ? "border-accent text-foreground"
          : "border-transparent text-muted hover:text-foreground",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function ConfigPanel(): React.ReactElement {
  const config = useSchemaStore((s) => s.config);
  const update = useSchemaStore((s) => s.updateConfig);
  const tables = useSchemaStore((s) => s.tables);
  const relationships = useSchemaStore((s) => s.relationships);

  const estimated = relationships
    .filter((r) => r.type !== "1:1")
    .reduce(
      (acc, r) => acc * ((r.minChildren + r.maxChildren) / 2 || 1),
      config.primaryRowCount,
    );

  return (
    <div className="space-y-5 p-5">
      <Section title="Generation">
        <NumberField label="Primary Row Count" value={config.primaryRowCount} onChange={(v) => update({ primaryRowCount: v })} />
        <NumberField label="Random Seed" value={config.seed} onChange={(v) => update({ seed: v })} />
        <NumberField label="Batch Size" value={config.batchSize} onChange={(v) => update({ batchSize: v })} />
        <SelectField
          label="Locale"
          value={config.locale}
          options={["en_US", "en_GB", "de_DE", "fr_FR", "es_ES", "ja_JP"]}
          onChange={(v) => update({ locale: v })}
        />
      </Section>

      <Section title="Estimate">
        <div className="rounded-md border border-border bg-panel-2 p-3">
          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <Stat label="Tables" value={tables.length} />
            <Stat label="Relationships" value={relationships.length} />
            <Stat label="Primary Rows" value={config.primaryRowCount.toLocaleString()} />
            <Stat label="Est. Total Rows" value={Math.round(estimated).toLocaleString()} highlight />
          </div>
        </div>
      </Section>

      <Section title="PostgreSQL Connection">
        <TextField label="Host" value={config.dbHost} onChange={(v) => update({ dbHost: v })} />
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="Port" value={config.dbPort} onChange={(v) => update({ dbPort: v })} />
          <TextField label="User" value={config.dbUser} onChange={(v) => update({ dbUser: v })} />
        </div>
        <TextField label="Database" value={config.dbName} onChange={(v) => update({ dbName: v })} />
        <button
          type="button"
          className="flex w-full items-center justify-center gap-2 rounded-md border border-border bg-panel-2 py-2 text-xs hover:bg-[#1d2230]"
        >
          <Database className="h-3.5 w-3.5" />
          Test Connection
        </button>
      </Section>
    </div>
  );
}

function ExportPanel(): React.ReactElement {
  const [format, setFormat] = useState<ExportFormat>("sql");
  const tables = useSchemaStore((s) => s.tables);

  const formats: Array<{ id: ExportFormat; label: string; desc: string; icon: React.ReactNode }> = [
    { id: "sql", label: "SQL Dump", desc: "PostgreSQL INSERT statements", icon: <FileCode2 className="h-4 w-4" /> },
    { id: "csv", label: "CSV", desc: "One file per table with headers", icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: "json", label: "JSON", desc: "Full schema + data tree", icon: <FileJson className="h-4 w-4" /> },
    { id: "direct", label: "Direct Seed", desc: "Stream into PostgreSQL", icon: <Database className="h-4 w-4" /> },
  ];

  const previewTable = tables[0];
  const previewRows = previewTable ? MOCK_PREVIEW_ROWS[previewTable.name] ?? [] : [];

  return (
    <div className="space-y-5 p-5">
      <Section title="Format">
        <div className="grid grid-cols-2 gap-2">
          {formats.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={clsx(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                format === f.id
                  ? "border-accent bg-accent/10"
                  : "border-border bg-panel-2 hover:bg-[#1d2230]",
              )}
            >
              <span className={clsx(format === f.id ? "text-accent" : "text-muted")}>{f.icon}</span>
              <span className="text-xs font-medium">{f.label}</span>
              <span className="text-[10px] text-muted">{f.desc}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Preview">
        <div className="overflow-hidden rounded-md border border-border bg-panel-2">
          <div className="flex items-center justify-between border-b border-border bg-panel px-3 py-2">
            <span className="font-mono text-[11px]">{previewTable?.name}</span>
            <span className="text-[10px] text-muted">{previewRows.length} of N rows</span>
          </div>
          <div className="max-h-56 overflow-auto">
            <table className="w-full text-[10px]">
              <thead className="bg-panel/60 text-muted">
                <tr>
                  {previewTable?.columns.map((c) => (
                    <th key={c.id} className="px-2 py-1 text-left font-mono font-normal">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, i) => (
                  <tr key={i} className="border-t border-border/60">
                    {previewTable?.columns.map((c) => (
                      <td key={c.id} className="truncate px-2 py-1 font-mono">
                        {String(row[c.name] ?? "—")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Section>

      <button
        type="button"
        className="flex w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-accent to-accent-2 py-2.5 text-xs font-medium text-white hover:opacity-90"
      >
        <Download className="h-3.5 w-3.5" />
        {format === "direct" ? "Seed Database" : `Export as ${format.toUpperCase()}`}
      </button>
    </div>
  );
}

function ProgressPanel(): React.ReactElement {
  const progress = useSchemaStore((s) => s.progress);
  const tables = useSchemaStore((s) => s.tables);
  const reset = useSchemaStore((s) => s.resetProgress);
  const start = useSchemaStore((s) => s.startMockGeneration);

  const pct = progress.totalRows > 0 ? (progress.completedRows / progress.totalRows) * 100 : 0;

  return (
    <div className="space-y-5 p-5">
      <Section title="Overall">
        <div className="rounded-md border border-border bg-panel-2 p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-mono text-xl font-semibold">
              {progress.completedRows.toLocaleString()}
              <span className="text-xs text-muted">
                {" / "}
                {progress.totalRows.toLocaleString()}
              </span>
            </span>
            <span
              className={clsx(
                "rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider",
                progress.status === "running" && "bg-accent/20 text-accent",
                progress.status === "complete" && "bg-success/20 text-success",
                progress.status === "idle" && "bg-panel text-muted",
                progress.status === "error" && "bg-danger/20 text-danger",
              )}
            >
              {progress.status}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-panel">
            <div
              className="h-full bg-gradient-to-r from-accent to-accent-2 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-muted">
            <span>{progress.currentTable ? `Current: ${progress.currentTable}` : "—"}</span>
            <span>
              {progress.etaSeconds != null && progress.status === "running"
                ? `ETA ~${progress.etaSeconds}s`
                : pct.toFixed(1) + "%"}
            </span>
          </div>
        </div>
      </Section>

      <Section title="Per Table">
        <div className="space-y-2">
          {tables.map((t) => {
            const p = progress.perTable[t.id];
            const tablePct = p && p.total > 0 ? (p.completed / p.total) * 100 : 0;
            return (
              <div key={t.id} className="rounded-md border border-border bg-panel-2 p-2">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-mono">{t.name}</span>
                  <span className="text-muted">
                    {p ? `${p.completed.toLocaleString()} / ${p.total.toLocaleString()}` : "—"}
                  </span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-panel">
                  <div className="h-full bg-accent transition-all" style={{ width: `${tablePct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Log">
        <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border bg-[#0a0c12] p-3 font-mono text-[10px]">
          {progress.log.length === 0 ? (
            <span className="text-muted">No activity yet · click "Generate Data"</span>
          ) : (
            progress.log.map((l, i) => (
              <div
                key={i}
                className={clsx(
                  l.level === "error" && "text-danger",
                  l.level === "warn" && "text-warn",
                  l.level === "info" && "text-muted",
                )}
              >
                <span className="text-foreground/40">
                  {new Date(l.timestamp).toLocaleTimeString()} ·{" "}
                </span>
                {l.message}
              </div>
            ))
          )}
        </div>
      </Section>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={start}
          disabled={progress.status === "running"}
          className="flex-1 rounded-md bg-gradient-to-r from-accent to-accent-2 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {progress.status === "complete" ? "Run Again" : "Start"}
        </button>
        <button
          type="button"
          onClick={reset}
          className="flex-1 rounded-md border border-border bg-panel-2 py-2 text-xs hover:bg-[#1d2230]"
        >
          Reset
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
        {title}
      </div>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }): React.ReactElement {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
      />
    </label>
  );
}

function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }): React.ReactElement {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
      />
    </label>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }): React.ReactElement {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-panel-2 px-3 py-1.5 font-mono text-xs outline-none focus:border-accent"
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string | number; highlight?: boolean }): React.ReactElement {
  return (
    <div>
      <div className="text-[10px] uppercase text-muted">{label}</div>
      <div className={clsx("font-mono text-sm", highlight ? "text-accent" : "text-foreground")}>{value}</div>
    </div>
  );
}
