"use client";

import { useId, useRef, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Plus, PlugZap } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { createConnectionSchema } from "@relatrix/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { focusFirstError } from "@/lib/focus-first-error";
import { cn } from "@/lib/utils";
import {
  useCreateConnection,
  useProbeConnection,
  useTestConnection,
  useUpdateConnection,
} from "../hooks/use-connections";
import { parseConnectionString } from "../lib/connection-string";
import { DIALECTS } from "../lib/dialects";
import { TestResult } from "./test-result";
import type { ApiError, DbConnection, DbDialect, TestConnectionResult } from "@relatrix/contracts";

// When editing, an empty password keeps the saved one
const editConnectionSchema = createConnectionSchema.extend({ password: z.string() });

// ── Types ─────────────────────────────────────────────────────────────────────

type FieldKey = "name" | "host" | "port" | "database" | "username" | "password";
type FieldErrors = Partial<Record<FieldKey, string>>;
type View = "fields" | "url-import";

// ── API error → field mapper ──────────────────────────────────────────────────

const FIELD_KEYWORDS: [FieldKey, RegExp][] = [
  ["host",     /\b(host|hostname|address|server)\b/],
  ["port",     /\bport\b/],
  ["database", /\b(database|db|schema)\b/],
  ["username", /\b(username|user|login)\b/],
  ["password", /\b(password|credentials?|auth)\b/],
  // Last: "host name" and "database name" are about the host and the database
  ["name",     /\b(name|label|title)\b/],
];

function mapApiErrorToField(err: unknown): { field: FieldKey | null; message: string } {
  const apiErr = err as ApiError;
  const message = apiErr?.message ?? "An error occurred";
  // A body the API refused lists its messages by field
  const details = apiErr?.details as Partial<Record<string, string[]>> | undefined;
  for (const [field] of FIELD_KEYWORDS) {
    const first = details?.[field]?.[0];
    if (first) return { field, message: first };
  }
  const lc = message.toLowerCase();
  for (const [field, keywords] of FIELD_KEYWORDS) {
    if (keywords.test(lc)) return { field, message };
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
  const [sslAllowSelfSigned, setSslAllowSelfSigned] = useState(edit?.sslAllowSelfSigned ?? false);

  // ── Validation state ─────────────────────────────────────────────────────
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  // ── Async state ──────────────────────────────────────────────────────────
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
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
      setSslAllowSelfSigned(edit.sslAllowSelfSigned);
    } else {
      setName("");
      setDialect("postgresql");
      setHost("localhost");
      setPort(5432);
      setDatabase("");
      setUsername("");
      setSsl(false);
      setSslAllowSelfSigned(false);
    }
    setPassword("");
    setTestResult(null);
    setFieldErrors({});
    setFormError(null);
    setView("fields");
    setUrlInput("");
    setUrlError(null);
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
    const result = schema.safeParse({ name, dialect, host, port, database, username, password, ssl, sslAllowSelfSigned });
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

  // ── URL import ───────────────────────────────────────────────────────────

  const onUrlChange = (value: string): void => {
    setUrlInput(value);
    if (urlError) setUrlError(null);
  };

  const onNext = (): void => {
    const result = parseConnectionString(urlInput);
    if (!result.ok) {
      setUrlError(result.error);
      focusFirstError(formRef.current);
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
    setSslAllowSelfSigned(fields.sslAllowSelfSigned);
    setFieldErrors({});
    setView("fields");
    setUrlInput("");
    setUrlError(null);
  };

  // ── Save / test ──────────────────────────────────────────────────────────

  const save = async (): Promise<string | null> => {
    const errors = runValidation();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstError(formRef.current);
      return null;
    }
    setFieldErrors({});
    setFormError(null);

    const values = { name, dialect, host, port, database, username, password, ssl, sslAllowSelfSigned };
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
          sslAllowSelfSigned: d.sslAllowSelfSigned,
          ...(d.password ? { password: d.password } : {}),
        });
        toast.success(`Saved ${name}`);
        return updated.id;
      } else {
        const parsed = createConnectionSchema.safeParse(values);
        if (!parsed.success) return null; // runValidation already reported it
        const created = await create.mutateAsync(parsed.data);
        toast.success(`Saved ${name}`);
        return created.id;
      }
    } catch (err) {
      const { field, message } = mapApiErrorToField(err);
      if (field) {
        setFieldErrors({ [field]: message });
        focusFirstError(formRef.current);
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

  const targetChanged =
    edit !== undefined &&
    (host !== edit.host || port !== edit.port || database !== edit.database || username !== edit.username || ssl !== edit.ssl || sslAllowSelfSigned !== edit.sslAllowSelfSigned);

  const onTest = async (): Promise<void> => {
    setTestResult(null);
    setFormError(null);
    // The saved password never reaches the browser, so without a new one only
    // the saved connection can be tested, not the changes in this form
    if (!password && (!edit || targetChanged)) {
      setFieldErrors((prev) => ({
        ...prev,
        password: edit ? "Enter the password to test your changes." : "Enter a password to test the connection.",
      }));
      focusFirstError(formRef.current);
      return;
    }
    try {
      setTestResult(
        edit && !password
          ? await test.mutateAsync(edit.id)
          : await probe.mutateAsync({ dialect, host, port, database, username, password, ssl, sslAllowSelfSigned }),
      );
    } catch (err) {
      const { field, message } = mapApiErrorToField(err);
      if (field) {
        setFieldErrors({ [field]: message });
        focusFirstError(formRef.current);
      } else {
        setFormError(message);
      }
    }
  };

  const isSaving = create.isPending || update.isPending;
  const isTesting = probe.isPending || test.isPending;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? trigger : (
        <DialogTrigger asChild>
          <Button size="lg">
            {edit ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {edit ? "Edit" : "New connection"}
          </Button>
        </DialogTrigger>
      )}

      <DialogContent className="gap-5 sm:max-w-[560px]">
        {view === "url-import" ? (
          <form
            ref={formRef}
            noValidate
            onSubmit={(e) => { e.preventDefault(); onNext(); }}
            className="grid gap-5"
          >
            <DialogHeader>
              <DialogTitle>Import a connection string</DialogTitle>
              <DialogDescription>
                Paste the URL to fill in the form. Nothing is saved until you review it.
              </DialogDescription>
            </DialogHeader>
            <Field label="Connection string" error={urlError}>
              <Textarea
                autoFocus
                name="connection-string"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                rows={3}
                value={urlInput}
                onChange={(e) => onUrlChange(e.target.value)}
                onKeyDown={(e) => {
                  // A URL has no line breaks, so Enter submits
                  if (e.key === "Enter") { e.preventDefault(); onNext(); }
                }}
                placeholder="postgresql://user:password@host:5432/database"
                className="resize-none font-mono"
              />
            </Field>
            <div className="flex items-center justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => { setView("fields"); setUrlInput(""); setUrlError(null); }}
              >
                <ArrowLeft aria-hidden="true" />
                Back
              </Button>
              <Button type="submit">Fill in the form</Button>
            </div>
          </form>
        ) : (
          <form
            ref={formRef}
            noValidate
            onSubmit={(e) => { e.preventDefault(); void onSave(); }}
            onChange={() => setTestResult(null)}
            className="grid gap-5"
          >
            <DialogHeader>
              <DialogTitle>{edit ? "Edit connection" : "New connection"}</DialogTitle>
              <DialogDescription>Passwords are encrypted before they’re stored.</DialogDescription>
            </DialogHeader>

            {!edit && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Database type" className="flex gap-2">
                  {DIALECTS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={dialect === d.value}
                      onClick={() => { setDialect(d.value); setPort(d.defaultPort); }}
                      className={cn(
                        "h-8 rounded-lg border px-3 text-[13px] transition-colors",
                        dialect === d.value
                          ? "border-primary bg-primary/15 font-medium"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                <Button type="button" variant="link" className="px-0 text-brand" onClick={() => setView("url-import")}>
                  Import from URL
                </Button>
              </div>
            )}

            <Field label="Name" error={fieldErrors.name}>
              <Input
                name="name"
                autoComplete="off"
                value={name}
                onChange={(e) => { setName(e.target.value); clearError("name"); }}
                placeholder="Local Postgres"
                autoFocus
              />
            </Field>

            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <Field label="Host" error={fieldErrors.host}>
                <Input
                  name="host"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={host}
                  onChange={(e) => { setHost(e.target.value); clearError("host"); }}
                  placeholder="localhost"
                  className="font-mono"
                />
              </Field>
              <Field label="Port" error={fieldErrors.port}>
                <Input
                  name="port"
                  inputMode="numeric"
                  autoComplete="off"
                  value={port || ""}
                  onChange={(e) => { setPort(Number(e.target.value.replace(/\D/g, ""))); clearError("port"); }}
                  className="font-mono"
                />
              </Field>
            </div>

            <Field label="Database" error={fieldErrors.database}>
              <Input
                name="database"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={database}
                onChange={(e) => { setDatabase(e.target.value); clearError("database"); }}
                placeholder="my_database"
                className="font-mono"
              />
            </Field>

            <div className="grid grid-cols-1 gap-x-3 gap-y-5 sm:grid-cols-2">
              <Field label="Username" error={fieldErrors.username}>
                <Input
                  name="db-username"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={username}
                  onChange={(e) => { setUsername(e.target.value); clearError("username"); }}
                  placeholder="postgres"
                  className="font-mono"
                />
              </Field>
              <Field
                label="Password"
                hint={edit ? "Leave empty to keep the saved one." : undefined}
                error={fieldErrors.password}
              >
                <Input
                  type="password"
                  name="db-password"
                  // Not the person's own account: keeps password managers from filling in their login
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                  className="font-mono"
                />
              </Field>
            </div>

            <Switch
              label="Require SSL"
              hint="Encrypts traffic. Most hosted databases need it."
              checked={ssl}
              onChange={(on) => { setSsl(on); setTestResult(null); }}
            />
            {ssl && (
              <Switch
                label="Accept self-signed certificates"
                hint="Skips the check that this is the real server. Only for servers you trust."
                checked={sslAllowSelfSigned}
                onChange={(on) => { setSslAllowSelfSigned(on); setTestResult(null); }}
              />
            )}

            {testResult && <TestResult result={testResult} />}
            {formError && (
              <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-danger-soft">
                {formError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <Button type="button" variant="outline" onClick={() => void onTest()} disabled={isTesting || isSaving} className="sm:mr-auto">
                {isTesting ? <Loader2 className="animate-spin" aria-hidden="true" /> : <PlugZap aria-hidden="true" />}
                {isTesting ? "Testing…" : "Test connection"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSaving || isTesting}>
                {isSaving ? "Saving…" : "Save connection"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Switch({ label, hint, checked, onChange }: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}): React.ReactElement {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-[13px] font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150",
          checked ? "bg-primary" : "bg-panel-3 ring-1 ring-border ring-inset",
        )}
      >
        <span className={cn("size-4 rounded-full bg-white transition-transform duration-150", checked && "translate-x-4")} />
      </button>
    </div>
  );
}
