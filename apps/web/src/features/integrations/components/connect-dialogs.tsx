"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveAiIntegrationSchema, saveEmailIntegrationSchema, saveErrorsIntegrationSchema, saveSandboxIntegrationSchema, type AiProvider } from "@relatrix/contracts";
import { useSaveAi, useSaveEmail, useSaveErrors, useSaveSandbox } from "../hooks/use-integrations";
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

const NO_MAIL_SERVER = { host: "", port: "587", username: "", password: "", from: "", accountPassword: "" };
type MailField = keyof typeof NO_MAIL_SERVER;

export function ConnectEmailDialog({ onClose }: Props): React.ReactElement {
  const [values, setValues] = useState(NO_MAIL_SERVER);
  const [errors, setErrors] = useState<Partial<Record<MailField, string>>>({});
  const save = useSaveEmail();

  const field = (name: MailField) => ({
    name: `smtp-${name}`,
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setValues((v) => ({ ...v, [name]: e.target.value }));
      setErrors({});
    },
  });

  const onSubmit = async (): Promise<void> => {
    const parsed = saveEmailIntegrationSchema.safeParse(values);
    if (!parsed.success) {
      // The first thing wrong with each field
      return setErrors(Object.fromEntries([...parsed.error.issues].reverse().map((i) => [i.path[0], i.message])));
    }
    try {
      await save.mutateAsync(parsed.data);
      toast.success("Email connected", { description: "We sent you a test email through it." });
      onClose();
    } catch (err) {
      const { message, code } = err as Error & { code?: string };
      setErrors(code === "FORBIDDEN" ? { accountPassword: message } : { host: message });
    }
  };

  return (
    <ConnectDialog
      title="Connect your email"
      description="If you forget your password, the reset link is sent through this mail server. Relatrix sends you a test email, then stores the password encrypted."
      pending={save.isPending}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_6rem]">
        <Field label="Mail server" info="mailServer" error={errors.host}>
          <Input {...field("host")} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="smtp.example.com" autoFocus />
        </Field>
        <Field label="Port" error={errors.port}>
          <Input {...field("port")} inputMode="numeric" autoComplete="off" />
        </Field>
      </div>
      <Field label="User name" error={errors.username} hint="Often your whole email address.">
        <Input {...field("username")} autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </Field>
      <Field label="Mail password" error={errors.password}>
        <Input {...field("password")} type="password" autoComplete="new-password" />
      </Field>
      <Field label="Send from" error={errors.from}>
        <Input {...field("from")} type="email" autoComplete="off" placeholder="you@example.com" />
      </Field>
      <Field label="Your Relatrix password" error={errors.accountPassword} hint="To make sure it’s you, because reset links will go this way.">
        <Input {...field("accountPassword")} type="password" autoComplete="current-password" />
      </Field>
    </ConnectDialog>
  );
}

export function ConnectErrorsDialog({ onClose }: Props): React.ReactElement {
  const [dsn, setDsn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const save = useSaveErrors();

  const onSubmit = async (): Promise<void> => {
    const parsed = saveErrorsIntegrationSchema.safeParse({ dsn });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      await save.mutateAsync(parsed.data);
      toast.success("Error reports connected", { description: "A test event is in your Sentry project." });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ConnectDialog
      title="Connect error reports"
      description="Relatrix sends a test event to your Sentry project, then stores its address encrypted."
      pending={save.isPending}
      onSubmit={onSubmit}
      onClose={onClose}
    >
      <Field label="DSN" info="dsn" error={error}>
        <Input name="sentry-dsn" autoComplete="off" autoCapitalize="none" spellCheck={false} value={dsn} placeholder="https://key@o0.ingest.sentry.io/0" onChange={(e) => { setDsn(e.target.value); setError(null); }} className="font-mono" autoFocus />
      </Field>
      <p className="text-xs text-pretty text-muted-foreground">
        Sentry gets the same messages you see in Relatrix. When your own database refuses something, its message can quote a value from your data.
      </p>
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
