"use client";

import { useState } from "react";
import { Bug, FlaskConical, Mail, Sparkles, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { InfoTip } from "@/components/ui/info-tip";
import type { Term } from "@/lib/glossary";
import { cn, formatRelative } from "@/lib/utils";
import type { IntegrationKind, Integrations } from "@relatrix/contracts";
import { useIntegrations, useRemoveIntegration } from "../hooks/use-integrations";
import { AI_PROVIDER_LABELS } from "../lib/providers";
import { ConnectAiDialog, ConnectEmailDialog, ConnectErrorsDialog, ConnectSandboxDialog } from "./connect-dialogs";

const NAMES: Record<IntegrationKind, string> = { ai: "AI", sandbox: "Test database", email: "Email", errors: "Error reports" };

const DISCONNECT: Record<IntegrationKind, { title: string; description: string }> = {
  ai: { title: "Disconnect the AI service?", description: "Relatrix forgets the key. To stop it from working at all, delete it on the service’s website too." },
  sandbox: { title: "Disconnect the test database?", description: "Relatrix forgets its address and password. The server itself isn’t touched." },
  email: { title: "Disconnect your email?", description: "Relatrix forgets the mail server and its password." },
  errors: { title: "Disconnect error reports?", description: "Nothing more is sent to your Sentry project. What is already there stays." },
};

export function IntegrationsView(): React.ReactElement {
  const query = useIntegrations();
  if (query.isPending) return <div role="status" aria-label="Loading integrations" className="h-64 animate-pulse rounded-lg bg-panel" />;
  if (query.isError) return <ErrorState title="Couldn’t load your integrations" error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  return <Loaded data={query.data} />;
}

function Loaded({ data: { ai, sandbox, email, errors, server } }: { data: Integrations }): React.ReactElement {
  const [connecting, setConnecting] = useState<IntegrationKind | null>(null);
  const [removing, setRemoving] = useState<IntegrationKind | null>(null);
  const remove = useRemoveIntegration();

  const onRemove = async (): Promise<void> => {
    if (!removing) return;
    try {
      await remove.mutateAsync(removing);
      toast.success(`${NAMES[removing]} disconnected`);
      setRemoving(null);
    } catch (err) {
      toast.error("Couldn’t disconnect it", { description: (err as Error).message });
    }
  };

  return (
    <div className="space-y-10">
      <section aria-labelledby="yours">
        <h2 id="yours" className="text-base font-semibold">Yours</h2>
        <p className="mt-1 mb-4 text-[13px] text-muted-foreground">Only your account uses these.</p>
        <ul className="divide-y divide-border rounded-lg border border-border bg-panel">
          <Row
            icon={Sparkles}
            name={NAMES.ai}
            term="ai"
            about="Drafts a schema from a description, and suggests what a design is missing. Relatrix uses it only when you ask."
            state={ai && `${AI_PROVIDER_LABELS[ai.provider]}, key ending in ${ai.keyEnd}. Saved ${formatRelative(ai.savedAt)}`}
            onConnect={() => setConnecting("ai")}
            onRemove={() => setRemoving("ai")}
          />
          <Row
            icon={FlaskConical}
            name={NAMES.sandbox}
            term="testDatabase"
            about={server.sandbox ? "The Lab already works with this server’s shared one. Connect your own to use that instead." : "The Lab needs one to rehearse updates, test queries and check tenants."}
            state={sandbox && `${sandbox.username} on ${sandbox.host}:${sandbox.port}. Saved ${formatRelative(sandbox.savedAt)}`}
            onConnect={() => setConnecting("sandbox")}
            onRemove={() => setRemoving("sandbox")}
          />
          <Row
            icon={Mail}
            name={NAMES.email}
            term="mailServer"
            about={server.email ? "Password reset links already reach you through this server’s email. Connect your own to use that instead." : "Sends you a link if you forget your password. Without it, no link can reach you."}
            state={email && `${email.from} through ${email.host}:${email.port}. Saved ${formatRelative(email.savedAt)}`}
            onConnect={() => setConnecting("email")}
            onRemove={() => setRemoving("email")}
          />
          <Row
            icon={Bug}
            name={NAMES.errors}
            term="errorReports"
            about={`Tells your own Sentry project when a generation or Lab run fails, or a page crashes.${server.errorTracking ? " Whoever runs this server already hears of its faults, without your data." : ""}`}
            state={errors && `Project ${errors.projectId} at ${errors.host}. Saved ${formatRelative(errors.savedAt)}`}
            onConnect={() => setConnecting("errors")}
            onRemove={() => setRemoving("errors")}
          />
        </ul>
      </section>

      {connecting === "ai" && <ConnectAiDialog onClose={() => setConnecting(null)} />}
      {connecting === "sandbox" && <ConnectSandboxDialog onClose={() => setConnecting(null)} />}
      {connecting === "email" && <ConnectEmailDialog onClose={() => setConnecting(null)} />}
      {connecting === "errors" && <ConnectErrorsDialog onClose={() => setConnecting(null)} />}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={removing ? DISCONNECT[removing].title : ""}
        description={removing ? DISCONNECT[removing].description : ""}
        confirmLabel="Disconnect"
        pendingLabel="Disconnecting…"
        pending={remove.isPending}
        onConfirm={() => void onRemove()}
      />
    </div>
  );
}

function Row({ icon: Icon, name, term, about, state, onConnect, onRemove }: {
  icon: LucideIcon;
  name: string;
  term: Term;
  about: string;
  /** What is connected, or null. */
  state: string | null;
  onConnect: () => void;
  onRemove: () => void;
}): React.ReactElement {
  return (
    <li className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <Icon className={cn("size-5 shrink-0 max-sm:hidden", state ? "text-brand" : "text-muted-foreground")} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <h3 className="flex items-center gap-1 text-sm font-medium">{name}<InfoTip term={term} /></h3>
        <p className="mt-0.5 max-w-prose text-[13px] text-pretty text-muted-foreground">{about}</p>
        {state && <p className="mt-2 text-[13px] break-words text-success">{state}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        {state && <Button variant="ghost" aria-label={`Disconnect ${name}`} onClick={onRemove}>Disconnect</Button>}
        <Button variant="outline" aria-label={`${state ? "Change" : "Connect"} ${name}`} onClick={onConnect}>{state ? "Change" : "Connect"}</Button>
      </div>
    </li>
  );
}
