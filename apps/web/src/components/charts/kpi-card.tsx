"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string;
  delta?: number; // signed percent change
  hint?: string;
  icon: React.ReactNode;
  accent?: "primary" | "info" | "success" | "warn" | "danger";
  spark?: number[]; // tiny sparkline values
}

const ACCENTS: Record<NonNullable<Props["accent"]>, { bg: string; fg: string }> = {
  primary: { bg: "bg-primary/15", fg: "text-primary" },
  info: { bg: "bg-info/15", fg: "text-info" },
  success: { bg: "bg-success/15", fg: "text-success" },
  warn: { bg: "bg-warn/15", fg: "text-warn" },
  danger: { bg: "bg-danger/15", fg: "text-danger" },
};

export function KpiCard({
  label,
  value,
  delta,
  hint,
  icon,
  accent = "primary",
  spark,
}: Props): React.ReactElement {
  const a = ACCENTS[accent];
  const positive = (delta ?? 0) >= 0;

  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <div className="flex items-start justify-between">
        <div className={cn("flex h-8 w-8 items-center justify-center rounded-md", a.bg, a.fg)}>
          {icon}
        </div>
        {delta !== undefined && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
              positive ? "bg-success/15 text-success" : "bg-danger/15 text-danger",
            )}
          >
            {positive ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
            {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
          <div className="mt-0.5 font-mono text-2xl font-semibold leading-tight">{value}</div>
          {hint && <div className="mt-0.5 text-[10px] text-muted-foreground">{hint}</div>}
        </div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={a.fg} />}
      </div>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }): React.ReactElement {
  const w = 80;
  const h = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const step = w / (values.length - 1);
  const points = values
    .map((v, i) => `${i * step},${h - ((v - min) / span) * h}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-6 w-20", color)} preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
