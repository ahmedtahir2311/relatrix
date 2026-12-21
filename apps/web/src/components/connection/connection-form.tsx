"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  Loader2,
  Pencil,
  Plus,
  Shield,
  XCircle,
} from "lucide-react";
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
import { createConnectionSchema } from "@relatrix/contracts";
import { z } from "zod";

// When editing, an empty password keeps the saved one
const editConnectionSchema = createConnectionSchema.extend({ password: z.string() });
import { cn } from "@/lib/utils";
import type {
  ApiError,
  DbConnection,
  DbDialect,
  TestConnectionResult,
} from "@relatrix/contracts";

// ── Types ─────────────────────────────────────────────────────────────────────

const DIALECTS: { value: DbDialect; label: string; defaultPort: number; future?: boolean }[] = [
  { value: "postgresql", label: "PostgreSQL", defaultPort: 5432 },
  { value: "mysql", label: "MySQL", defaultPort: 3306, future: true },
];

type FieldKey = "name" | "host" | "port" | "database" | "username" | "password";
type FieldErrors = Partial<Record<FieldKey, string>>;
type View = "fields" | "url-import";

interface ParsedFields {
  dialect: DbDialect;
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  ssl: boolean;
}

// ── URL parser ────────────────────────────────────────────────────────────────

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

// ── API error → field mapper ──────────────────────────────────────────────────

const FIELD_KEYWORDS: [FieldKey, string[]][] = [
  ["name",     ["name", "label", "title"]],
  ["host",     ["host", "hostname", "address", "server"]],
  ["port",     ["port"]],
  ["database", ["database", "db", "schema"]],
  ["username", ["username", "user", "login"]],
  ["password", ["password", "credential", "auth"]],
];

function mapApiErrorToField(err: unknown): { field: FieldKey | null; message: string } {
  const apiErr = err as ApiError;
  const message = apiErr?.message ?? "An error occurred";
  const lc = message.toLowerCase();
  for (const [field, keywords] of FIELD_KEYWORDS) {
    if (keywords.some((kw) => lc.includes(kw))) return { field, message };
  }
  // Check structured details array
  if (Array.isArray(apiErr?.details)) {
    const first = (apiErr.details as { field?: string; message?: string }[])[0];
    if (first?.field) return { field: first.field as FieldKey, message: first.message ?? message };
  }
  return { field: null, message };
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  edit?: DbConnection;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ConnectionForm({ edit, trigger, open: controlledOpen, onOpenChange }: Props): React.ReactElement {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (v: boolean): void => {
    onOpenChange?.(v);
    setInternalOpen(v);
  };

  // ── View / URL import state ──────────────────────────────────────────────
  const [view, setView] = useState<View>("fields");
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);

  // ── Field state ──────────────────────────────────────────────────────────
  const [name, setName] = useState(edit?.name ?? "");
  const [dialect, setDialect] = useState<DbDialect>(edit?.dialect ?? "postgresql");
  const [host, setHost] = useState(edit?.host ?? "localhost");
  const [port, setPort] = useState(edit?.port ?? 5432);
  const [database, setDatabase] = useState(edit?.database ?? "");
  const [username, setUsername] = useState(edit?.username ?? "");
  const [password, setPassword] = useState("");
  const [ssl, setSsl] = useState(edit?.ssl ?? false);

  // ── Validation state ─────────────────────────────────────────────────────
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  // ── Tabs ─────────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState("connection");

  // ── Async state ──────────────────────────────────────────────────────────
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  const create = useCreateConnection();
  const update = useUpdateConnection();
  const test = useTestConnection();
  const probe = useProbeConnection();

  // ── Reset on open ────────────────────────────────────────────────────────
  const resetAll = (): void => {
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
    setFieldErrors({});
    setFormError(null);
    setView("fields");
    setUrlInput("");
    setUrlError(null);
    setActiveTab("connection");
  };

  // Reset all fields whenever the dialog transitions from closed to open.
  // Adjusted directly during render (React's recommended pattern for
  // "resetting state when a prop changes") rather than in an effect, so it
  // happens before the reset-open paint instead of causing an extra one.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) resetAll();
  }

  // ── Validation helpers ───────────────────────────────────────────────────

  const runValidation = (): FieldErrors => {
    const errors: FieldErrors = {};
    const schema = edit ? editConnectionSchema : createConnectionSchema;
    const result = schema.safeParse({ name, dialect, host, port, database, username, password, ssl });
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as FieldKey;
        if (field && !errors[field]) errors[field] = issue.message;
      }
    }
    return errors;
  };

  const clearError = (field: FieldKey): void => {
    if (fieldErrors[field]) setFieldErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });
    if (formError) setFormError(null);
  };

  // Input className helper — adds red border when field has an error
  const inputCn = (field: FieldKey, base = ""): string =>
    cn(base, fieldErrors[field] && "border-danger/60 focus-visible:ring-danger/40");

  // ── URL import ───────────────────────────────────────────────────────────

  const onUrlChange = (value: string): void => {
    setUrlInput(value);
    if (urlError) setUrlError(null);
  };

  const onNext = (): void => {
    const result = parseConnectionString(urlInput);
    if (!result.ok) { setUrlError(result.error); return; }
    const { fields } = result;
    setDialect(fields.dialect);
    setHost(fields.host);
    setPort(fields.port);
    setDatabase(fields.database);
    setUsername(fields.username);
    setPassword(fields.password);
    setSsl(fields.ssl);
    setFieldErrors({});
    setView("fields");
    setUrlInput("");
    setUrlError(null);
  };

  // ── Save / test ──────────────────────────────────────────────────────────

  const save = async (): Promise<string | null> => {
    const errors = runValidation();
    if (Object.keys(errors).length > 0) {
      // Auto-switch to tab containing errors
      const connFields: FieldKey[] = ["host", "port", "database", "username", "password"];
      if (connFields.some((f) => errors[f])) setActiveTab("connection");
      setFieldErrors(errors);
      return null;
    }
    setFieldErrors({});
    setFormError(null);

    const values = { name, dialect, host, port, database, username, password, ssl };
    try {
      if (edit) {
        const parsed = editConnectionSchema.safeParse(values);
        if (!parsed.success) return null; // runValidation already reported it
        // The dialect of a saved connection can't change; an empty password keeps the saved one
        const d = parsed.data;
        const updated = await update.mutateAsync({
          id: edit.id,
          name: d.name,
          host: d.host,
          port: d.port,
          database: d.database,
          username: d.username,
          ssl: d.ssl,
          ...(d.password ? { password: d.password } : {}),
        });
        toast.success("Connection saved");
        return updated.id;
      } else {
        const parsed = createConnectionSchema.safeParse(values);
        if (!parsed.success) return null; // runValidation already reported it
        const created = await create.mutateAsync(parsed.data);
        toast.success("Connection saved");
        return created.id;
      }
    } catch (err) {
      const { field, message } = mapApiErrorToField(err);
      if (field) {
        setFieldErrors({ [field]: message });
        // Switch to the right tab if the error is on a connection-tab field
        const connFields: FieldKey[] = ["host", "port", "database", "username", "password"];
        if (connFields.includes(field)) setActiveTab("connection");
      } else {
        setFormError(message);
      }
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
        setFieldErrors((prev) => ({ ...prev, password: "Enter a password to test the connection" }));
        setActiveTab("connection");
        return;
      }
      const r = await probe.mutateAsync({ dialect, host, port, database, username, password, ssl });
      setTestResult(r);
      if (r.ok) toast.success("Connection ok", { description: `${r.serverVersion} · ${r.latencyMs}ms` });
      else toast.error("Connection failed", { description: r.error });
    } catch (err) {
      const { field, message } = mapApiErrorToField(err);
      if (field) {
        setFieldErrors({ [field]: message });
        const connFields: FieldKey[] = ["host", "port", "database", "username", "password"];
        if (connFields.includes(field)) setActiveTab("connection");
      } else {
        toast.error("Test failed", { description: message });
      }
    } finally {
      setIsTesting(false);
    }
  };

  const connPreview = `${dialect}://${username || "user"}:***@${host || "host"}:${port}/${database || "db"}`;
  const isSaving = create.isPending || update.isPending;
  const isProbing = probe.isPending;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? trigger : (
        <DialogTrigger asChild>
          <Button size="sm">
            {edit ? <Pencil className="mr-2 h-3.5 w-3.5" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            {edit ? "Edit" : "New Connection"}
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-[640px]">

        {/* ── URL Import view ─────────────────────────────────────────────── */}
        {view === "url-import" && (
          <>
            <DialogHeader className="border-b border-border px-6 py-4">
              <DialogTitle className="text-base">Import from Connection String</DialogTitle>
            </DialogHeader>

            <div className="flex flex-col gap-4 px-6 py-6">
              <p className="text-sm text-muted-foreground">
                Paste your connection URL below. The form will be pre-filled so you can review before saving.
              </p>
              <div>
                <Label className="mb-2 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Connection String
                </Label>
                <textarea
                  autoFocus
                  value={urlInput}
                  onChange={(e) => onUrlChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onNext(); }}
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
                  Supports <code className="font-mono">postgresql://</code> and <code className="font-mono">postgres://</code> · passwords stored encrypted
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

        {/* ── Fields view ─────────────────────────────────────────────────── */}
        {view === "fields" && (
          <>
            <DialogHeader className="border-b border-border px-6 py-4">
              <DialogTitle className="text-base">
                {edit ? "Edit Connection" : "New Connection"}
              </DialogTitle>
            </DialogHeader>

            <div className="flex flex-col">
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
                      onClick={() => { if (d.future) return; setDialect(d.value); setPort(d.defaultPort); }}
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
                <Field label="Connection Name" error={fieldErrors.name}>
                  <Input
                    value={name}
                    onChange={(e) => { setName(e.target.value); clearError("name"); }}
                    placeholder="e.g. Local Postgres"
                    className={inputCn("name", "text-sm")}
                    autoFocus
                  />
                </Field>
              </div>

              {/* Tabbed fields */}
              <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col">
                <div className="border-b border-border px-6">
                  <TabsList variant="line" className="h-10 gap-0">
                    <TabsTrigger value="connection" className="relative px-3 text-xs">
                      Connection
                      {(["host", "port", "database", "username", "password"] as FieldKey[]).some((f) => fieldErrors[f]) && (
                        <span className="ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-danger text-[9px] font-bold text-white">
                          {(["host", "port", "database", "username", "password"] as FieldKey[]).filter((f) => fieldErrors[f]).length}
                        </span>
                      )}
                    </TabsTrigger>
                    <TabsTrigger value="security" className="px-3 text-xs">
                      <Shield className="mr-1.5 h-3 w-3" />
                      Security
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="connection" className="mt-0 px-6 py-4">
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-3">
                      <Field label="Host" className="col-span-2" error={fieldErrors.host}>
                        <Input
                          value={host}
                          onChange={(e) => { setHost(e.target.value); clearError("host"); }}
                          className={inputCn("host", "font-mono text-sm")}
                          placeholder="localhost"
                        />
                      </Field>
                      <Field label="Port" error={fieldErrors.port}>
                        <Input
                          type="number"
                          value={port}
                          onChange={(e) => { setPort(Number(e.target.value) || 0); clearError("port"); }}
                          className={inputCn("port", "font-mono text-sm")}
                        />
                      </Field>
                    </div>
                    <Field label="Database" error={fieldErrors.database}>
                      <Input
                        value={database}
                        onChange={(e) => { setDatabase(e.target.value); clearError("database"); }}
                        className={inputCn("database", "font-mono text-sm")}
                        placeholder="my_database"
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Username" error={fieldErrors.username}>
                        <Input
                          value={username}
                          onChange={(e) => { setUsername(e.target.value); clearError("username"); }}
                          className={inputCn("username", "font-mono text-sm")}
                          placeholder="postgres"
                        />
                      </Field>
                      <Field label={edit ? "Password (blank = keep)" : "Password"} error={fieldErrors.password}>
                        <Input
                          type="password"
                          value={password}
                          onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                          className={inputCn("password", "font-mono text-sm")}
                          placeholder={edit ? "••••••••" : ""}
                        />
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
                <div className={cn("mx-6 mb-1 flex items-center gap-2 rounded-md border px-3 py-2 text-xs", testResult.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger")}>
                  {testResult.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">
                    {testResult.ok
                      ? `Connected · ${testResult.serverVersion} · ${testResult.latencyMs}ms`
                      : (testResult.error ?? "Connection failed")}
                  </span>
                </div>
              )}

              {/* Form-level API error */}
              {formError && (
                <div className="mx-6 mb-1 flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                  {formError}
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
                  <Button onClick={onSave} disabled={isSaving || isTesting || isProbing}>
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

// ── Field wrapper ─────────────────────────────────────────────────────────────

function Field({
  label,
  className,
  error,
  children,
}: {
  label: string;
  className?: string;
  error?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={className}>
      <Label
        className={cn(
          "mb-1.5 block text-[10px] font-semibold uppercase tracking-wider",
          error ? "text-danger" : "text-muted-foreground",
        )}
      >
        {label}
      </Label>
      {children}
      {error && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-danger">
          <XCircle className="h-3 w-3 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
