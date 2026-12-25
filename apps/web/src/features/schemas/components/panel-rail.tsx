"use client";

import { PanelLeftOpen, PanelRightOpen } from "lucide-react";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { cn } from "@/lib/utils";

interface Props {
  side: "left" | "right";
  label: string;
  openLabel: string;
  onOpen: () => void;
}

/** What is left of an editor side panel when it's collapsed. */
export function PanelRail({ side, label, openLabel, onOpen }: Props): React.ReactElement {
  return (
    <aside
      className={cn(
        "flex w-10 shrink-0 flex-col items-center gap-3 border-border bg-panel py-2",
        side === "left" ? "border-r" : "border-l",
      )}
    >
      <TooltipIconButton
        icon={side === "left" ? <PanelLeftOpen /> : <PanelRightOpen />}
        label={openLabel}
        side={side === "left" ? "right" : "left"}
        className="text-muted-foreground hover:text-foreground"
        onClick={onOpen}
      />
      <span className="rotate-180 text-xs text-muted-foreground select-none [writing-mode:vertical-rl]" aria-hidden="true">
        {label}
      </span>
    </aside>
  );
}
