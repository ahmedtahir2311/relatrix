"use client";

import { cn } from "@/lib/utils";

interface Props {
  size?: "sm" | "md" | "lg";
  label?: string;
  className?: string;
  fullscreen?: boolean;
}

export function LoadingSpinner({
  size = "md",
  label,
  className,
  fullscreen = false,
}: Props): React.ReactElement {
  const dim = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-8 w-8" : "h-6 w-6";
  const spinner = (
    <div className={cn("flex flex-col items-center justify-center gap-2", className)}>
      <div className={cn(dim, "animate-spin rounded-full border-2 border-border border-t-primary")} />
      {label && <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</span>}
    </div>
  );
  if (fullscreen) {
    return (
      <div className="flex h-full w-full flex-1 items-center justify-center">
        {spinner}
      </div>
    );
  }
  return spinner;
}
