"use client";

import { CloudAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  /** The rejected value of a query. Its message is shown under the title. */
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
  action?: React.ReactNode;
  className?: string;
}

function messageOf(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === "ERR_NETWORK" || code === "NETWORK_ERROR" || code === "ECONNABORTED") {
    return "The server didn’t respond. Check your connection, then try again.";
  }
  // Axios's own wording, used when the response had no message from the API
  if (!message || message.startsWith("Request failed with status code")) {
    return "Something went wrong on our side. Try again in a moment.";
  }
  return message;
}

/** A request failed. Never show an empty state for this: the data may well exist. */
export function ErrorState({ title, error, onRetry, retrying, action, className }: Props): React.ReactElement {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-panel p-10 text-center",
        className,
      )}
    >
      <CloudAlert className="size-7 text-danger" aria-hidden="true" />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-1 max-w-md text-xs text-pretty text-muted-foreground">{messageOf(error)}</p>
      </div>
      <div className="flex items-center gap-2">
        {onRetry && (
          <Button size="sm" variant="outline" onClick={onRetry} disabled={retrying}>
            <RefreshCw className={cn(retrying && "animate-spin")} aria-hidden="true" />
            {retrying ? "Retrying…" : "Try again"}
          </Button>
        )}
        {action}
      </div>
    </div>
  );
}
