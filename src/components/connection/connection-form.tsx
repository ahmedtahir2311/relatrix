"use client";

import { useEffect, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateConnection,
  useTestConnection,
  useUpdateConnection,
} from "@/hooks/queries/use-connections";
import { createConnectionSchema } from "@/lib/validators";
import type { DbConnection, DbDialect } from "@/types/connection.types";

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
  const [autoTest, setAutoTest] = useState(true);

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
    }
  }, [open, edit]);

  const onSubmit = async (): Promise<void> => {
    const parsed = createConnectionSchema.safeParse({
      name,
      dialect,
      host,
      port,
      database,
      username,
      password,
      ssl,
    });
    if (!parsed.success) {
      toast.error("Invalid input", { description: parsed.error.issues[0]?.message });
      return;
    }
    try {
      let id: string;
      if (edit) {
        const updated = await update.mutateAsync({ id: edit.id, ...parsed.data });
        id = updated.id;
        toast.success("Connection updated");
      } else {
        const created = await create.mutateAsync(parsed.data);
        id = created.id;
        toast.success("Connection saved");
      }
      if (autoTest) {
        try {
          const r = await test.mutateAsync(id);
          if (r.ok) toast.success("Connection ok", { description: `${r.serverVersion} · ${r.latencyMs}ms` });
          else toast.error("Connection failed", { description: r.error });
        } catch {
          /* test errors are surfaced separately */
        }
      }
      setOpen(false);
    } catch (err) {
      toast.error("Could not save", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ?? (
        <DialogTrigger asChild>
          <Button size="sm">
            {edit ? <Pencil className="mr-2 h-3.5 w-3.5" /> : <Plus className="mr-2 h-3.5 w-3.5" />}
            {edit ? "Edit" : "New Connection"}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{edit ? "Edit Connection" : "New Database Connection"}</DialogTitle>
          <DialogDescription className="sr-only">
            {edit ? "Update database connection details." : "Add a database connection for direct seeding."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Local Postgres" />
          </Field>
          <Field label="Dialect">
            <Select value={dialect} onValueChange={(v) => setDialect(v as DbDialect)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="postgresql">PostgreSQL</SelectItem>
                <SelectItem value="mysql">MySQL (future)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Host" className="col-span-2">
              <Input value={host} onChange={(e) => setHost(e.target.value)} className="font-mono" />
            </Field>
            <Field label="Port">
              <Input
                type="number"
                value={port}
                onChange={(e) => setPort(Number(e.target.value) || 0)}
                className="font-mono"
              />
            </Field>
          </div>
          <Field label="Database">
            <Input value={database} onChange={(e) => setDatabase(e.target.value)} className="font-mono" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Username">
              <Input value={username} onChange={(e) => setUsername(e.target.value)} className="font-mono" />
            </Field>
            <Field label={edit ? "Password (leave blank to keep)" : "Password"}>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={ssl}
              onChange={(e) => setSsl(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border"
            />
            Require SSL
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={autoTest}
              onChange={(e) => setAutoTest(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-border"
            />
            Test connection after save
          </label>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={create.isPending || update.isPending || test.isPending}>
            {create.isPending || update.isPending ? "Saving…" : test.isPending ? "Testing…" : "Save"}
          </Button>
        </DialogFooter>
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
      <Label className="mb-1 block text-[10px] uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
