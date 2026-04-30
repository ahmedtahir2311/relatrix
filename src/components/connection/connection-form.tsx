"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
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
import { useCreateConnection } from "@/hooks/queries/use-connections";
import { createConnectionSchema } from "@/lib/validators";
import type { DbDialect } from "@/types/connection.types";

export function ConnectionForm(): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [dialect, setDialect] = useState<DbDialect>("postgresql");
  const [host, setHost] = useState("localhost");
  const [port, setPort] = useState(5432);
  const [database, setDatabase] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [ssl, setSsl] = useState(false);
  const create = useCreateConnection();

  const reset = (): void => {
    setName("");
    setDialect("postgresql");
    setHost("localhost");
    setPort(5432);
    setDatabase("");
    setUsername("");
    setPassword("");
    setSsl(false);
  };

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
      await create.mutateAsync(parsed.data);
      toast.success("Connection saved");
      reset();
      setOpen(false);
    } catch (err) {
      toast.error("Could not save", { description: String((err as Error).message ?? err) });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="mr-2 h-3.5 w-3.5" />
          New Connection
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>New Database Connection</DialogTitle>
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
            <Field label="Password">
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
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={create.isPending}>
            {create.isPending ? "Saving…" : "Save"}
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
