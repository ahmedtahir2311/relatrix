"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, Loader2, Pencil, PlugZap } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { formatRelative } from "@/lib/utils";
import { useRevealCredentials, useTestConnection } from "../hooks/use-connections";
import { buildConnectionString } from "../lib/connection-string";
import { dialectLabel } from "../lib/dialects";
import { ConnectionStatus } from "./connection-status";
import { TestResult } from "./test-result";
import type { DbConnection, TestConnectionResult } from "@relatrix/contracts";

const REVEAL_MS = 20_000;

interface Props {
  connection: DbConnection;
  onClose: () => void;
  onEdit: () => void;
}

export function ConnectionDetailsDialog({ connection: c, onClose, onEdit }: Props): React.ReactElement {
  const test = useTestConnection();
  const reveal = useRevealCredentials();
  const copyRequest = useRevealCredentials();
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);
  // Held only while it's on screen, so every later reveal is a new request
  // that the API throttles and audits
  const [password, setPassword] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Hide it again by itself: a shared screen or an unattended desk
  useEffect(() => {
    if (password === null) return;
    const timer = setTimeout(() => setPassword(null), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [password]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const onToggle = async (): Promise<void> => {
    if (password !== null) {
      setPassword(null);
      return;
    }
    try {
      setPassword((await reveal.mutateAsync(c.id)).password);
    } catch (err) {
      toast.error("Couldn’t reveal the password", { description: (err as Error).message });
    }
  };

  const onCopy = async (): Promise<void> => {
    try {
      const secret = password ?? (await copyRequest.mutateAsync(c.id)).password;
      await navigator.clipboard.writeText(buildConnectionString(c, secret));
      setCopied(true);
    } catch (err) {
      toast.error("Couldn’t copy the connection string", { description: (err as Error).message });
    }
  };

  const onTest = async (): Promise<void> => {
    setTestResult(null);
    try {
      setTestResult(await test.mutateAsync(c.id));
    } catch (err) {
      toast.error("Couldn’t run the test", { description: (err as Error).message });
    }
  };

  const details: Array<[string, string]> = [
    ["Host", c.host],
    ["Port", String(c.port)],
    ["Database", c.database],
    ["Username", c.username],
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="gap-5 sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="pr-8 break-words">{c.name}</DialogTitle>
          <DialogDescription>
            {dialectLabel(c.dialect)}, {!c.ssl ? "SSL off" : c.sslAllowSelfSigned ? "SSL required, any certificate" : "SSL required"}
          </DialogDescription>
        </DialogHeader>

        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Connection string</p>
          <div className="flex items-center gap-1 rounded-lg border border-border bg-panel-2 py-1.5 pr-1.5 pl-3">
            <code translate="no" className="min-w-0 flex-1 font-mono text-xs leading-5 break-all">
              {buildConnectionString(c, password ?? undefined)}
            </code>
            <TooltipIconButton
              icon={reveal.isPending ? <Loader2 className="animate-spin" /> : password !== null ? <EyeOff /> : <Eye />}
              label={password !== null ? "Hide password" : "Reveal password"}
              disabled={reveal.isPending}
              onClick={() => void onToggle()}
            />
            <TooltipIconButton
              icon={copyRequest.isPending ? <Loader2 className="animate-spin" /> : copied ? <Check className="text-success" /> : <Copy />}
              label={copied ? "Copied" : "Copy with password"}
              disabled={copyRequest.isPending}
              onClick={() => void onCopy()}
            />
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd translate="no" className="mt-0.5 font-mono text-[13px] break-all">{value}</dd>
            </div>
          ))}
          <div>
            <dt className="text-xs text-muted-foreground">Status</dt>
            <dd className="mt-1"><ConnectionStatus status={c.status} /></dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Last tested</dt>
            <dd className="mt-0.5 text-[13px]" title={c.lastTestedAt ? new Date(c.lastTestedAt).toLocaleString() : undefined}>
              {c.lastTestedAt ? formatRelative(c.lastTestedAt) : "Never"}
            </dd>
          </div>
        </dl>

        {testResult ? (
          <TestResult result={testResult} />
        ) : (
          c.status === "failed" && c.lastError && (
            <p className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs break-words text-danger-soft">
              Last error: {c.lastError}
            </p>
          )
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onEdit}>
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <Button onClick={() => void onTest()} disabled={test.isPending}>
            {test.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <PlugZap aria-hidden="true" />}
            {test.isPending ? "Testing…" : "Test connection"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
