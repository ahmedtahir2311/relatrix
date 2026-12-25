import { CircleCheck, CircleX } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TestConnectionResult } from "@relatrix/contracts";

export function TestResult({ result, className }: { result: TestConnectionResult; className?: string }): React.ReactElement {
  const Icon = result.ok ? CircleCheck : CircleX;
  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs",
        result.ok ? "border-success/30 bg-success/10 text-success" : "border-danger/30 bg-danger/10 text-danger-soft",
        className,
      )}
    >
      <Icon className="mt-px size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-medium">{result.ok ? `Connected in ${result.latencyMs} ms` : "Couldn’t connect"}</p>
        <p className="mt-0.5 break-words">
          {result.ok ? result.serverVersion : (result.error ?? "Check the host, port, and credentials, then test again.")}
        </p>
      </div>
    </div>
  );
}
