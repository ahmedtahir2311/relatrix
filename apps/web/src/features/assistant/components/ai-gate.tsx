"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AI_PROVIDER_LABELS, useIntegrations } from "@/features/integrations";

interface Props {
  /** What the AI would do here, to say why a key is needed. */
  need: string;
  /** What is sent to the AI service. */
  sends: string;
  children: React.ReactNode;
}

/** Shows what needs an AI key once the user has one, and how to get there until then. */
export function AiGate({ need, sends, children }: Props): React.ReactElement {
  const { data, isPending, isError, refetch } = useIntegrations();
  if (isPending) return <p role="status" className="text-[13px] text-muted-foreground">Checking your AI service…</p>;
  if (isError) {
    return (
      <div role="alert" className="text-[13px]">
        <p>Couldn’t check your AI service.</p>
        <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void refetch()}>Try again</Button>
      </div>
    );
  }
  if (!data.ai) {
    return (
      <div className="rounded-md border border-border bg-panel-2 p-4">
        <p className="text-[13px] text-pretty">{need} It works with your own key from Anthropic or OpenAI, so connect one first.</p>
        <Button asChild size="sm" className="mt-3"><Link href="/integrations">Connect an AI service</Link></Button>
      </div>
    );
  }
  return (
    <>
      {children}
      <p className="mt-3 text-xs text-pretty text-muted-foreground">
        {sends} {data.ai.provider === "anthropic" ? "Anthropic" : AI_PROVIDER_LABELS.openai} gets it with your key and bills you for it.
      </p>
    </>
  );
}
