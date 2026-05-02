"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Database, Loader2, Pencil, Plus, Shield, XCircle } from "lucide-react";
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

  useEffect(() => {
    if (open && edit) {
      setName(edit.name);
      setDialect(edit.dialect);
      setHost(edit.host);
      setPort(edit.port);
      setDatabase(edit.database);
      setUsername(edit.username);
      setPassword("");
      setSsl(edit.ssl);
      setTestResult(null);
    }
    if (open && !edit) {
      setName("");
      setDialect("postgresql");
      setHost("localhost");
      setPort(5432);
      setDatabase("");
      setUsername("");
      setPassword("");
      setSsl(false);
      setTestResult(null);
    }
  }, [open, edit]);

  const validate = (): ReturnType<typeof createConnectionSchema.safeParse> => {
    return createConnectionSchema.safeParse({ name, dialect, host, port, database, username, password, ssl });
  };

  const save = async (): Promise<string | null> => {
    const parsed = validate();
    if (!parsed.success) {
      toast.error("Invalid input", { description: parsed.error.issues[0]?.message });
      return null;
    }
    try {
      if (edit) {
        const updated = await update.mutateAsync({ id: edit.id, ...parsed.data });
        toast.success("Connection saved");
        return updated.id;
      } else {
        const created = await create.mutateAsync(parsed.data);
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

  const onTestAndSave = async (): Promise<void> => {
    setTestResult(null);
    setIsTesting(true);
    try {
      const id = await save();
      if (!id) return;
      const r = await test.mutateAsync(id);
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
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-md",
                      d.value === "postgresql" ? "bg-blue-500/20" : "bg-orange-500/20",
                    )}
                  >
                    <Database
                      className={cn(
                        "h-4 w-4",
                        d.value === "postgresql" ? "text-blue-400" : "text-orange-400",
                      )}
                    />
                  </div>
                  <div>
                    <div className="text-sm font-medium leading-none">{d.label}</div>
                    {d.future && (
                      <div className="mt-0.5 text-[10px] text-muted-foreground">Coming soon</div>
                    )}
                  </div>
                  {dialect === d.value && !d.future && (
                    <CheckCircle2 className="ml-auto h-4 w-4 shrink-0 text-primary" />
                  )}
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
                <TabsTrigger value="connection" className="px-3 text-xs">
                  Connection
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
                  <Field label="Host" className="col-span-2">
                    <Input
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      className="font-mono text-sm"
                      placeholder="localhost"
                    />
                  </Field>
                  <Field label="Port">
                    <Input
                      type="number"
                      value={port}
                      onChange={(e) => setPort(Number(e.target.value) || 0)}
                      className="font-mono text-sm"
                    />
                  </Field>
                </div>
                <Field label="Database">
                  <Input
                    value={database}
                    onChange={(e) => setDatabase(e.target.value)}
                    className="font-mono text-sm"
                    placeholder="my_database"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Username">
                    <Input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="font-mono text-sm"
                      placeholder="postgres"
                    />
                  </Field>
                  <Field label={edit ? "Password (blank = keep)" : "Password"}>
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="font-mono text-sm"
                      placeholder={edit ? "••••••••" : ""}
                    />
                  </Field>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="security" className="mt-0 px-6 py-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border border-border bg-panel-2 px-4 py-3">
                  <div>
                    <div className="text-sm font-medium">Require SSL</div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      Encrypt the connection with TLS/SSL
                    </div>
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
                    <span
                      className={cn(
                        "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-lg ring-0 transition-transform duration-200",
                        ssl ? "translate-x-4" : "translate-x-0",
                      )}
                    />
                  </button>
                </div>
              </div>
            </TabsContent>
          </Tabs>

          {/* Connection string preview */}
          <div className="border-t border-border px-6 py-3">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Connection String
            </p>
            <div className="flex items-center rounded-md border border-border bg-panel-2 px-3 py-2">
              <code className="flex-1 truncate font-mono text-[11px] text-muted-foreground">
                {connPreview}
              </code>
            </div>
          </div>

          {/* Test result banner */}
          {testResult && (
            <div
              className={cn(
                "mx-6 mb-3 flex items-center gap-2 rounded-md border px-3 py-2 text-xs",
                testResult.ok
                  ? "border-success/30 bg-success/10 text-success"
                  : "border-danger/30 bg-danger/10 text-danger",
              )}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">
                {testResult.ok
                  ? `Connected · ${testResult.serverVersion} · ${testResult.latencyMs}ms`
                  : (testResult.error ?? "Connection failed")}
              </span>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-border px-6 py-4">
            <Button
              variant="secondary"
              onClick={onTestAndSave}
              disabled={isTesting || isSaving}
              className="gap-2"
            >
              {isTesting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Database className="h-3.5 w-3.5" />
              )}
              {isTesting ? "Testing…" : "Test Connection"}
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={onSave} disabled={isSaving || isTesting}>
                {isSaving ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className={className}>
      <Label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
