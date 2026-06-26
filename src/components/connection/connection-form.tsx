"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Database, Loader2, Pencil, Plus, Shield, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCreateConnection,
  useProbeConnection,
  useTestConnection,
  useUpdateConnection,
} from "@/hooks/queries/use-connections";
import { createConnectionSchema } from "@/lib/validators";
import type { DbConnection, DbDialect, TestConnectionResult } from "@/types/connection.types";
import { cn } from "@/lib/utils";

const DIALECTS: { value: DbDialect; label: string; defaultPort: number; future?: boolean }[] = [
  { value: "postgresql", label: "PostgreSQL", defaultPort: 5432 },
  { value: "mysql", label: "MySQL", defaultPort: 3306, future: true },
];

interface ParsedFields {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
}

function parseConnectionString(raw: string): { ok: true; fields: ParsedFields } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: "Enter a connection string" };

  const normalised = trimmed.replace(/^postgres:\/\//, "postgresql://");

  let url: URL;
  try {
    url = new URL(normalised);
  } catch {
    return { ok: false, error: "Invalid URL — expected dialect://user:pass@host:port/database" };
  }

  const proto = url.protocol.replace(":", "");
  if (proto !== "postgresql" && proto !== "mysql" && proto !== "postgres") {
    return { ok: false, error: `Unsupported dialect "${proto}" — use postgresql:// or mysql://` };
  }

  const dialect: DbDialect = proto === "mysql" ? "mysql" : "postgresql";
  const database = url.pathname.replace(/^\//, "");
  if (!database) return { ok: false, error: "Database name is missing from the path" };

  const ssl =
    url.searchParams.get("sslmode") === "require" ||
    url.searchParams.get("ssl") === "true" ||
    url.searchParams.get("ssl") === "1";

  return {
    ok: true,
    fields: {
      dialect,
      host: url.hostname || "localhost",
      port: url.port ? parseInt(url.port, 10) : dialect === "mysql" ? 3306 : 5432,
      database,
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      ssl,
    },
  };
}

interface Props {
  edit?: DbConnection;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

type View = "fields" | "url-import";

export function ConnectionForm({ edit, trigger, open: controlledOpen, onOpenChange }: Props): React.ReactElement {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (v: boolean): void => {
    onOpenChange?.(v);
    setInternalOpen(v);
  };

  const [view, setView] = useState<View>("fields");
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);

  const [name, setName] = useState(edit?.name ?? "");
  const [dialect, setDialect] = useState<DbDialect>(edit?.dialect ?? "postgresql");
  const [host, setHost] = useState(edit?.host ?? "localhost");
  const [port, setPort] = useState(edit?.port ?? 5432);
  const [database, setDatabase] = useState(edit?.database ?? "");
  const [username, setUsername] = useState(edit?.username ?? "");
  const [password, setPassword] = useState("");
  const [ssl, setSsl] = useState(edit?.ssl ?? false);

  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const create = useCreateConnection();
  const update = useUpdateConnection();
  const test = useTestConnection();
  const probe = useProbeConnection();

  const resetFields = (): void => {
    if (edit) {
      setName(edit.name);
      setDialect(edit.dialect);
      setHost(edit.host);
      setPort(edit.port);
      setDatabase(edit.database);
      setUsername(edit.username);
      setSsl(edit.ssl);
    } else {
      setName("");
      setDialect("postgresql");
      setHost("localhost");
      setPort(5432);
      setDatabase("");
      setUsername("");
      setSsl(false);
    }
    setPassword("");
    setTestResult(null);
  };

  useEffect(() => {
    if (open) {
      resetFields();
      setView("fields");
      setUrlInput("");
      setUrlError(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onUrlChange = (value: string): void => {
    setUrlInput(value);
    if (urlError) setUrlError(null);
  };

  const onNext = (): void => {
    const result = parseConnectionString(urlInput);
    if (!result.ok) {
      setUrlError(result.error);
      return;
    }
    const { fields } = result;
    setDialect(fields.dialect);
    setHost(fields.host);
    setPort(fields.port);
    setDatabase(fields.database);
    setUsername(fields.username);
    setPassword(fields.password);
    setSsl(fields.ssl);
    setView("fields");
    setUrlInput("");
    setUrlError(null);
  };

  const validate = (): ReturnType<typeof createConnectionSchema.safeParse> =>
    createConnectionSchema.safeParse({ name, dialect, host, port, database, username, password, ssl });

  const save = async (): Promise<string | null> => {
    const result = validate();
    if (!result.success) {
      toast.error("Invalid input", { description: result.error.issues[0]?.message });
      return null;
    }
    try {
      if (edit) {
        const updated = await update.mutateAsync({ id: edit.id, ...result.data });
        toast.success("Connection saved");
        return updated.id;
      } else {
        const created = await create.mutateAsync(result.data);
        toast.success("Connection saved");
        return created.id;
      }
    } catch (err) {
      toast.error("Could not save", { description: String((err as Error).message ?? err) });
      return null;
    }
  };

  const onSave = async (): Promise<void> => {
    const id = await save();
    if (id) setOpen(false);
  };

  const onTest = async (): Promise<void> => {
    setTestResult(null);
    setIsTesting(true);
    try {
      // Editing with no new password → test the already-saved record
      if (edit && !password) {
        const r = await test.mutateAsync(edit.id);
        setTestResult(r);
        if (r.ok) toast.success("Connection ok", { description: `${r.serverVersion} · ${r.latencyMs}ms` });
        else toast.error("Connection failed", { description: r.error });
        return;
      }
      if (!password) {
        toast.error("Enter a password to test the connection");
        return;
      }
      // Probe with raw credentials — no record created
      const r = await probe.mutateAsync({ dialect, host, port, database, username, password, ssl });
      setTestResult(r);
      if (r.ok) toast.success("Connection ok", { description: `${r.serverVersion} · ${r.latencyMs}ms` });
      else toast.error("Connection failed", { description: r.error });
    } catch (err) {
      toast.error("Test failed", { description: String((err as Error).message ?? err) });
    } finally {
      setIsTesting(false);
    }
  };

  const connPreview = `${dialect}://${username || "user"}:***@${host || "host"}:${port}/${database || "db"}`;
  const isSaving = create.isPending || update.isPending;
  const isProbing = probe.isPending;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        trigger
      ) : (
        <DialogTrigger asChild>
          <Button size="sm">
            {edit ? <Pencil className="mr-2 h-3.5 w-3.5" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            {edit ? "Edit" : "New Connection"}
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[640px]">
        {/* ── URL Import view ──────────────────────────────────────────────────── */}
        {view === "url-import" && (
          <>
            <DialogHeader className="border-b border-border px-6 py-4">
              <DialogTitle className="text-base">Import from Connection String</DialogTitle>
            </DialogHeader>

            <div className="flex flex-col px-6 py-6 gap-4">
              <p className="text-sm text-muted-foreground">
                Paste your connection URL below. The form will be pre-filled with the parsed values so you can review them before saving.
              </p>

              <div>
                <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Connection String
                </Label>
                <textarea
                  autoFocus
                  value={urlInput}
                  onChange={(e) => onUrlChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onNext();
                  }}
                  rows={4}
                  spellCheck={false}
                  placeholder={"postgresql://username:password@host:5432/database\npostgresql://username:password@host:5432/database?sslmode=require"}
                  className={cn(
                    "w-full resize-none rounded-md border bg-panel-2 px-3 py-2.5 font-mono text-sm text-foreground placeholder:text-muted-foreground/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring transition",
                    urlError ? "border-danger/60 focus-visible:ring-danger/40" : "border-border",
                  )}
                />
                {urlError && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-danger">
                    <XCircle className="h-3 w-3 shrink-0" />
                    {urlError}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Supports <code className="font-mono">postgresql://</code> and <code className="font-mono">postgres://</code> · passwords are stored encrypted
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-border px-6 py-4">
              <Button variant="ghost" onClick={() => { setView("fields"); setUrlInput(""); setUrlError(null); }}>
                <ArrowLeft className="mr-2 h-3.5 w-3.5" />
                Back
              </Button>
              <Button onClick={onNext} disabled={!urlInput.trim()}>
                Next
                <ArrowRight className="ml-2 h-3.5 w-3.5" />
              </Button>
            </div>
          </>
        )}

        {/* ── Fields view ──────────────────────────────────────────────────────── */}
        {view === "fields" && (
          <>
            <DialogHeader className="border-b border-border px-6 py-4">
              <DialogTitle className="text-base">
                {edit ? "Edit Connection" : "New Connection"}
              </DialogTitle>
            </DialogHeader>

            <div className="flex flex-col gap-0">
              {/* Dialect picker */}
              <div className="border-b border-border px-6 py-4">
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Database Driver
                </p>
                <div className="flex gap-2">
                  {DIALECTS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      disabled={d.future}
                      onClick={() => {
                        if (d.future) return;
                        setDialect(d.value);
                        setPort(d.defaultPort);
                      }}
                      className={cn(
                        "flex flex-1 items-center gap-3 rounded-lg border px-4 py-3 text-left transition",
                        dialect === d.value && !d.future
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-panel-2 text-muted-foreground hover:border-border/80 hover:bg-panel-3",
                        d.future && "cursor-not-allowed opacity-40",
                      )}
                    >
                      <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-md", d.value === "postgresql" ? "bg-blue-500/20" : "bg-orange-500/20")}>
                        <Database className={cn("h-4 w-4", d.value === "postgresql" ? "text-blue-400" : "text-orange-400")} />
                      </div>
                      <div>
                        <div className="text-sm font-medium leading-none">{d.label}</div>
                        {d.future && <div className="mt-0.5 text-[10px] text-muted-foreground">Coming soon</div>}
                      </div>
                      {dialect === d.value && !d.future && <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-primary" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Connection name */}
              <div className="border-b border-border px-6 py-4">
                <Field label="Connection Name">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Local Postgres"
                    className="text-sm"
                    autoFocus
                  />
                </Field>
              </div>

              {/* Tabbed fields */}
              <Tabs defaultValue="connection" className="flex flex-col">
                <div className="border-b border-border px-6">
                  <TabsList variant="line" className="h-10 gap-0">
                    <TabsTrigger value="connection" className="px-3 text-xs">Connection</TabsTrigger>
                    <TabsTrigger value="security" className="px-3 text-xs">
                      <Shield className="mr-1.5 h-3 w-3" />
                      Security
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="connection" className="mt-0 px-6 py-4">
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <Field label="Host" className="col-span-2">
                        <Input value={host} onChange={(e) => setHost(e.target.value)} className="font-mono text-sm" placeholder="localhost" />
                      </Field>
                      <Field label="Port">
                        <Input type="number" value={port} onChange={(e) => setPort(Number(e.target.value) || 0)} className="font-mono text-sm" />
                      </Field>
                    </div>
                    <Field label="Database">
                      <Input value={database} onChange={(e) => setDatabase(e.target.value)} className="font-mono text-sm" placeholder="my_database" />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Username">
                        <Input value={username} onChange={(e) => setUsername(e.target.value)} className="font-mono text-sm" placeholder="postgres" />
                      </Field>
                      <Field label={edit ? "Password (blank = keep)" : "Password"}>
                        <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="font-mono text-sm" placeholder={edit ? "••••••••" : ""} />
                      </Field>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="security" className="mt-0 px-6 py-4">
                  <div className="flex items-center justify-between rounded-lg border border-border bg-panel-2 px-4 py-3">
                    <div>
                      <div className="text-sm font-medium">Require SSL</div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">Encrypt the connection with TLS/SSL</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ssl}
                      onClick={() => setSsl((v) => !v)}
                      className={cn(
                        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        ssl ? "bg-primary" : "bg-muted",
                      )}
                    >
                      <span className={cn("pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform duration-200", ssl ? "translate-x-4" : "translate-x-0")} />
                    </button>
                  </div>
                </TabsContent>
              </Tabs>

              {/* Connection string preview */}
              <div className="border-t border-border px-6 py-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Connection String
                  </p>
                  {!edit && (
                    <button
                      type="button"
                      onClick={() => setView("url-import")}
                      className="text-[11px] text-primary hover:underline"
                    >
                      Import from URL
                    </button>
                  )}
                </div>
                <div className="flex items-center rounded-md border border-border bg-panel-2 px-3 py-2">
                  <code className="flex-1 truncate font-mono text-[11px] text-muted-foreground">{connPreview}</code>
                </div>
              </div>

              {/* Test result banner */}
              {testResult && (
                <div className={cn("mx-6 mb-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs", testResult.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger")}>
                  {testResult.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">
                    {testResult.ok
                      ? `Connected · ${testResult.serverVersion} · ${testResult.latencyMs}ms`
                      : (testResult.error ?? "Connection failed")}
                  </span>
                </div>
              )}

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-border px-6 py-4">
                <Button variant="secondary" onClick={onTest} disabled={isTesting || isSaving || isProbing} className="gap-2">
                  {isTesting || isProbing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
                  {isTesting || isProbing ? "Testing…" : "Test Connection"}
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                  <Button onClick={onSave} disabled={isSaving || isTesting}>
                    {isSaving ? "Saving…" : "Save"}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
