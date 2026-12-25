"use client";

import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  label,
  className,
  size = "md",
}: {
  value: number;
  label: string;
  className?: string;
  size?: "sm" | "md";
}): React.ReactElement {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "overflow-hidden rounded-full bg-panel-3",
        size === "sm" ? "h-1" : "h-2",
        className,
      )}
    >
      <div
        className="h-full origin-left bg-primary transition-transform duration-500 ease-out"
        style={{ transform: `scaleX(${v / 100})` }}
      />
    </div>
  );
}
