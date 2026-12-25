import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  hasSchema: boolean;
  hasConnection: boolean;
}

/** Stands in for the charts until the first job has run: the way there, with what's done ticked off. */
export function GettingStarted({ hasSchema, hasConnection }: Props): React.ReactElement {
  const steps = [
    {
      title: "Create a schema",
      body: "Add tables, columns, and the relationships between them on the canvas.",
      done: hasSchema,
      href: "/schemas",
      action: "Go to schemas",
    },
    {
      title: "Generate a dataset",
      body: "Choose how many rows each table gets, then export SQL, CSV, or JSON.",
      done: false,
      href: "/generations",
      action: "Go to generations",
    },
    {
      title: "Connect a database (optional)",
      body: "Save a connection to seed a database directly instead of downloading a file.",
      done: hasConnection,
      href: "/connections",
      action: "Go to connections",
    },
  ];
  const next = steps.findIndex((s) => !s.done);

  return (
    <section className="rounded-lg border border-border bg-panel">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold">Generate your first dataset</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Activity, formats, and top schemas appear here after the first run.
        </p>
      </div>
      <ol className="divide-y divide-border">
        {steps.map((step, i) => (
          <li key={step.title} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4">
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums",
                step.done ? "border-success/40 bg-success/10 text-success" : "border-border text-muted-foreground",
              )}
            >
              {step.done ? <Check className="size-3.5" aria-label="Done" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-medium">{step.title}</h3>
              <p className="mt-0.5 text-[13px] text-pretty text-muted-foreground">{step.body}</p>
            </div>
            {!step.done && (
              <Button asChild variant={i === next ? "default" : "outline"} className="self-start sm:self-center">
                <Link href={step.href}>{step.action}</Link>
              </Button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
