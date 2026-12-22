"use client";

import { useState } from "react";
import { CheckCircle2, Database, FileCode2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConnectionsList } from "@/features/connections";
import { usePreviewMigration, useStartMigration } from "../hooks/use-migrations";
import { cn } from "@/lib/utils";
import { saveBlob } from "@/lib/save-blob";
import { downloadMigrationSql } from "../api/migrations.api";
import { PreviewDialog } from "./preview-dialog";
import type {
  CreateMigrationJobRequest,
  DbDialect,
  MigrationFormat,
  MigrationMode,
  MigrationPreview,
  PreviewMigrationRequest,
  Schema,
} from "@relatrix/contracts";

interface Props {
  schema: Schema;
}

const MODES: Array<{ id: MigrationMode; label: string; desc: string; destructive?: boolean }> = [
  {
    id: "safe",
    label: "Safe",
    desc: "CREATE TABLE IF NOT EXISTS — skips existing tables",
  },
  {
    id: "replace",
    label: "Replace",
    desc: "DROP TABLE IF EXISTS + CREATE — destructive, rebuilds structure",
    destructive: true,
  },
];

const FORMATS: Array<{ id: MigrationFormat; label: string; desc: string; icon: React.ReactNode }> = [
  {
    id: "SQL_FILE",
    label: "SQL File",
    desc: "Download as .sql migration file",
    icon: <FileCode2 className="h-4 w-4" />,
  },
  {
    id: "DIRECT_APPLY",
    label: "Apply to Database",
    desc: "Run DDL directly on a connection",
    icon: <Database className="h-4 w-4" />,
  },
];

export function MigrationPanel({ schema }: Props): React.ReactElement {
  const [mode, setMode] = useState<MigrationMode>("safe");
  const [format, setFormat] = useState<MigrationFormat>("SQL_FILE");
  const [connectionId, setConnectionId] = useState<string | undefined>();
  const [connError, setConnError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MigrationPreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const connections = useConnectionsList();
  const previewMut = usePreviewMigration();
  const startMut = useStartMigration();

  // A SQL file is written for PostgreSQL (there is no dialect picker yet);
  // applying to a connection uses that connection's dialect.
  const dialect: DbDialect =
    format === "DIRECT_APPLY"
      ? (connections.data?.find((c) => c.id === connectionId)?.dialect ?? "postgresql")
      : "postgresql";
  const previewConfig: PreviewMigrationRequest = { schemaId: schema.id, mode, dialect };

  const onPreview = async (): Promise<void> => {
    try {
      const data = await previewMut.mutateAsync(previewConfig);
      setPreview(data);
      setConfirmOpen(true);
    } catch (err) {
      toast.error("Preview failed", { description: String((err as Error).message ?? err) });
    }
  };

  const onMigrate = async (): Promise<void> => {
    if (format === "DIRECT_APPLY" && !connectionId) {
      setConnError("Select a connection to apply the migration");
      return;
    }
    setConnError(null);
    try {
      const data = await previewMut.mutateAsync(previewConfig);
      setPreview(data);
      setConfirmOpen(true);
    } catch (err) {
      toast.error("Preview failed", { description: String((err as Error).message ?? err) });
    }
  };

  const onConfirmStart = async (): Promise<void> => {
    try {
      let config: CreateMigrationJobRequest;
      if (format === "DIRECT_APPLY") {
        if (!connectionId) return; // onMigrate already asked for one
        config = { format, schemaId: schema.id, mode, connectionId };
      } else {
        config = { format, schemaId: schema.id, mode, dialect };
      }
      const job = await startMut.mutateAsync(config);
      setConfirmOpen(false);
      if (job.exportInfo) {
        toast.success("Migration SQL ready", {
          description: job.exportInfo.fileName,
          action: {
            label: "Download",
            // Fetched with the session token: opening the API URL in a new
            // tab would send none and get 401
            onClick: () => {
              downloadMigrationSql(job.id)
                .then((blob) => saveBlob(blob, job.exportInfo!.fileName))
                .catch((err: Error) => toast.error("Download failed", { description: err.message }));
            },
          },
        });
      } else {
        toast.success(`Migration complete · ${job.tablesApplied} tables applied`);
      }
    } catch (err) {
      toast.error("Migration failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <div className="space-y-6">
      <Section title="Migration Mode">
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                mode === m.id
                  ? m.destructive
                    ? "border-danger/60 bg-danger/10"
                    : "border-primary bg-primary/10"
                  : "border-border bg-panel-2 hover:bg-panel-3",
              )}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={cn(
                    "text-xs font-semibold",
                    mode === m.id
                      ? m.destructive
                        ? "text-danger"
                        : "text-primary"
                      : "text-foreground",
                  )}
                >
                  {m.label}
                </span>
                {mode === m.id && (
                  <CheckCircle2
                    className={cn("h-3.5 w-3.5", m.destructive ? "text-danger" : "text-primary")}
                  />
                )}
              </div>
              <span className="text-[10px] text-muted-foreground">{m.desc}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Target">
        <div className="grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFormat(f.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                format === f.id
                  ? "border-primary bg-primary/10"
                  : "border-border bg-panel-2 hover:bg-panel-3",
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

        {format === "DIRECT_APPLY" && (
          <div className="mt-3 space-y-1">
            <Label className={cn("text-[10px] uppercase tracking-wider", connError ? "text-danger" : "text-muted-foreground")}>
              Target Connection
            </Label>
            <Select value={connectionId} onValueChange={(v) => { setConnectionId(v); setConnError(null); }}>
              <SelectTrigger className={cn("mt-1", connError && "border-danger/60 focus-visible:ring-danger/40")}>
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
            {connError && (
              <p className="flex items-center gap-1 text-[11px] text-danger">
                <XCircle className="h-3 w-3 shrink-0" />
                {connError}
              </p>
            )}
          </div>
        )}
      </Section>

      <Section title="Schema">
        <div className="rounded-md border border-border bg-panel-2 p-3">
          <div className="space-y-1">
            {schema.tables.map((t) => (
              <div key={t.id} className="flex items-center justify-between text-[10px]">
                <span className="font-mono text-muted-foreground">{t.name}</span>
                <span className="text-muted-foreground/60">{t.columns.length} cols</span>
              </div>
            ))}
            {schema.tables.length === 0 && (
              <p className="text-[10px] text-muted-foreground">No tables defined yet.</p>
            )}
          </div>
        </div>
      </Section>

      <div className="flex gap-2">
        <Button
          variant="secondary"
          className="flex-1"
          onClick={onPreview}
          disabled={previewMut.isPending || schema.tables.length === 0}
        >
          <FileCode2 className="mr-2 h-3.5 w-3.5" />
          {previewMut.isPending ? "Loading…" : "Preview DDL"}
        </Button>
        <Button
          className="flex-1"
          onClick={onMigrate}
          disabled={
            previewMut.isPending ||
            startMut.isPending ||
            schema.tables.length === 0 ||
            (format === "DIRECT_APPLY" && !connectionId)
          }
        >
          <Database className="mr-2 h-3.5 w-3.5" />
          Migrate
        </Button>
      </div>

      <PreviewDialog
        open={confirmOpen}
        preview={preview}
        pending={startMut.isPending}
        onConfirm={onConfirmStart}
        onCancel={() => setConfirmOpen(false)}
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
