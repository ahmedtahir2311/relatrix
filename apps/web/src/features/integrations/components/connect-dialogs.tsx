"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveAiIntegrationSchema, saveSandboxIntegrationSchema, type AiProvider } from "@relatrix/contracts";
import { useSaveAi, useSaveSandbox } from "../hooks/use-integrations";
import { AI_PROVIDER_LABELS } from "../lib/providers";

interface Props {
  onClose: () => void;
}

export function ConnectAiDialog({ onClose }: Props): React.ReactElement {
  const [provider, setProvider] = useState<AiProvider>("anthropic");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useSaveAi();

  const onSubmit = async (): Promise<void> => {
    const parsed = saveAiIntegrationSchema.safeParse({ provider, apiKey });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      await save.mutateAsync(parsed.data);
      toast.success(`${AI_PROVIDER_LABELS[provider]} connected`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ConnectDialog
      title="Connect an AI service"
      description="Relatrix asks the service whether the key works, then stores it encrypted. Nobody can read it back, you included."
      pending={save.isPending}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <Field label="Service">
        <Select value={provider} onValueChange={(v) => { setProvider(v as AiProvider); setError(null); }}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries(AI_PROVIDER_LABELS).map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </Field>
      <Field label="API key" info="ai" error={error}>
        <Input type="password" name="api-key" autoComplete="new-password" value={apiKey} onChange={(e) => { setApiKey(e.target.value); setError(null); }} className="font-mono" autoFocus />
      </Field>
    </ConnectDialog>
  );
}

export function ConnectSandboxDialog({ onClose }: Props): React.ReactElement {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useSaveSandbox();

  const onSubmit = async (): Promise<void> => {
    const parsed = saveSandboxIntegrationSchema.safeParse({ url });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      await save.mutateAsync(parsed.data);
      toast.success("Test database connected");
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ConnectDialog
      title="Connect a test database"
      description="Relatrix creates and deletes databases on this server, so never use one that holds real data."
      pending={save.isPending}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <Field label="Address" info="connectionString" error={error} hint="For developers: what SANDBOX_DATABASE_URL would hold.">
        <Input name="sandbox-url" autoComplete="off" autoCapitalize="none" spellCheck={false} value={url} placeholder="postgresql://postgres:password@host:5432/postgres" onChange={(e) => { setUrl(e.target.value); setError(null); }} className="font-mono" autoFocus />
      </Field>
      <div className="text-xs text-muted-foreground">
        <p className="mb-1 text-foreground">The server must</p>
        <ul className="list-disc space-y-0.5 pl-4">
          <li>be PostgreSQL 15 or later</li>
          <li>hold no other databases</li>
          <li>let this user do everything (a superuser). Most hosted databases don’t allow that, so ask a developer to start one for you.</li>
        </ul>
      </div>
    </ConnectDialog>
  );
}

function ConnectDialog({ title, description, pending, onSubmit, onClose, children }: Props & {
  title: string;
  description: string;
  pending: boolean;
  onSubmit: () => Promise<void>;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="text-pretty">{description}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(e) => { e.preventDefault(); void onSubmit(); }} className="grid gap-4">
          {children}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Checking…" : "Check and save"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
