"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { GenerationPanel } from "./generation-panel";
import type { Schema } from "@/types/schema.types";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
}

export function GenerationDrawer({ schema, open, onClose }: Props): React.ReactElement {
  return (
    <>
      {/* Backdrop — click to close */}
      <div
        className={cn(
          "absolute inset-0 z-20 bg-background/40 backdrop-blur-[1px] transition-opacity duration-300",
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <div
        className={cn(
          "absolute inset-y-0 right-0 z-30 flex w-[440px] flex-col border-l border-border bg-panel shadow-2xl transition-transform duration-300 ease-in-out",
          open ? "translate-x-0" : "translate-x-full",
        )}
        aria-label="Generation panel"
      >
        <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Generate Dataset
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-panel-2 hover:text-foreground"
            aria-label="Close generation panel"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <GenerationPanel schema={schema} />
        </div>
      </div>
    </>
  );
}
