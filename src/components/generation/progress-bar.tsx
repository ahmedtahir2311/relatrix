"use client";

import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  className,
  size = "md",
}: {
  value: number;
  className?: string;
  size?: "sm" | "md";
}): React.ReactElement {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "overflow-hidden rounded-full bg-panel",
        size === "sm" ? "h-1" : "h-2",
        className,
      )}
    >
      <div
        className="h-full bg-gradient-to-r from-primary to-accent-2"
        style={{ width: `${v}%`, transition: "width 600ms ease-out" }}
      />
    </div>
  );
}
