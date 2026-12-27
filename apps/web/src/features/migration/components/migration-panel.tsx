"use client";

import { useState } from "react";
import { CheckCircle2, Database, FileCode2 } from "lucide-react";
import { toast } from "sonner";
import { InfoTip } from "@/components/ui/info-tip";
import type { Term } from "@/lib/glossary";
import { Button } from "@/components/ui/button";
import { useConnectionsList } from "@/features/connections";
import { usePreviewMigration, useStartMigration } from "../hooks/use-migrations";
import { cn, plural } from "@/lib/utils";
import { saveBlob } from "@/lib/save-blob";
import { downloadMigrationSql } from "../api/migrations.api";
import { ConnectionSelect } from "./connection-select";
import { UpdatePanel } from "./update-panel";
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

type PanelMode = MigrationMode | "update";

const MODES: Array<{ id: PanelMode; label: string; desc: string; destructive?: boolean }> = [
  {
    id: "safe",
    label: "Create",
    desc: "Creates the tables that are missing. Skips the ones that exist",
  },
  {
    id: "update",
    label: "Update",
    desc: "Changes existing tables to match the design. Keeps their rows",
  },
  {
    id: "replace",
    label: "Replace",
    desc: "Drops the tables and creates them again. Deletes their data",
    destructive: true,
  },
];

const FORMATS: Array<{ id: MigrationFormat; label: string; desc: string; icon: React.ReactNode }> = [
  {
    id: "SQL_FILE",
    label: "SQL file",
    desc: "Download as .sql migration file",
    icon: <FileCode2 className="h-4 w-4" />,
  },
  {
    id: "DIRECT_APPLY",
    label: "Apply to database",
    desc: "Run DDL directly on a connection",
    icon: <Database className="h-4 w-4" />,
  },
];

export function MigrationPanel({ schema }: Props): React.ReactElement {
  const [panelMode, setPanelMode] = useState<PanelMode>("safe");
  // Update has a form of its own
  const mode: MigrationMode = panelMode === "update" ? "safe" : panelMode;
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
      if (format === "SQL_FILE" && job.exportInfo) {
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
        toast.success(`Applied ${plural(job.tablesApplied, "table")} to the database`);
      }
    } catch (err) {
      toast.error("Migration failed", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <div className="space-y-6">
      <Section title="Mode" info="migrationMode">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={panelMode === m.id}
              onClick={() => setPanelMode(m.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                panelMode === m.id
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
                    panelMode === m.id
                      ? m.destructive
                        ? "text-danger"
                        : "text-brand"
                      : "text-foreground",
                  )}
                >
                  {m.label}
                </span>
                {panelMode === m.id && (
                  <CheckCircle2
                    className={cn("h-3.5 w-3.5", m.destructive ? "text-danger" : "text-brand")}
                  />
                )}
              </div>
              <span className="text-xs text-muted-foreground">{m.desc}</span>
            </button>
          ))}
        </div>
      </Section>

      {panelMode === "update" ? <UpdatePanel schema={schema} /> : <>
      <Section title="Target" info="migrationTarget">
        <div className="grid grid-cols-2 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={format === f.id}
              onClick={() => setFormat(f.id)}
              className={cn(
                "flex flex-col items-start gap-1 rounded-md border p-3 text-left transition",
                format === f.id
                  ? "border-primary bg-primary/10"
                  : "border-border bg-panel-2 hover:bg-panel-3",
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

        {format === "DIRECT_APPLY" && (
          <ConnectionSelect
            label="Target connection"
            value={connectionId}
            error={connError}
            onChange={(id) => { setConnectionId(id); setConnError(null); }}
          />
        )}
      </Section>

      <Section title="Schema">
        <div className="rounded-md border border-border bg-panel-2 p-3">
          <div className="space-y-1">
            {schema.tables.map((t) => (
              <div key={t.id} className="flex items-center justify-between text-xs">
                <span className="font-mono text-muted-foreground">{t.name}</span>
                <span className="text-muted-foreground">{plural(t.columns.length, "column")}</span>
              </div>
            ))}
            {schema.tables.length === 0 && (
              <p className="text-xs text-muted-foreground">No tables defined yet.</p>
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
          <FileCode2 className="h-3.5 w-3.5" />
          {previewMut.isPending ? "Loading…" : "Preview DDL"}
        </Button>
        <Button
          className="flex-1"
          onClick={onMigrate}
          disabled={
            previewMut.isPending ||
            startMut.isPending ||
            schema.tables.length === 0
          }
        >
          <Database className="h-3.5 w-3.5" />
          Migrate
        </Button>
      </div>
      </>}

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
