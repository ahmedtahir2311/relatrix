"use client";

import { useId, useState } from "react";
import { Info } from "lucide-react";
import { Popover } from "radix-ui";
import { GLOSSARY, type Term } from "@/lib/glossary";
import { cn } from "@/lib/utils";

/**
 * The "i" beside a word that needs explaining. Pointing at it shows the
 * explanation; a click or a tap keeps it open, since touch screens can't point.
 */
export function InfoTip({ term, className }: { term: Term; className?: string }): React.ReactElement {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [kept, setKept] = useState(false);
  const { term: name, text } = GLOSSARY[term];
  const show = (on: boolean, keep: boolean): void => { setOpen(on); setKept(on && keep); };

  return (
    <Popover.Root open={open} onOpenChange={(on) => show(on, on)}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`What is this? ${name}`}
          aria-haspopup={undefined}
          aria-describedby={open ? id : undefined}
          onPointerEnter={(e) => { if (e.pointerType === "mouse" && !kept) show(true, false); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse" && !kept) show(false, false); }}
          onClick={(e) => {
            // Already open from pointing at it: the click keeps it, it doesn't close it
            e.preventDefault();
            show(!kept, true);
          }}
          className={cn(
            "relative inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground aria-expanded:text-brand pointer-coarse:after:absolute pointer-coarse:after:-inset-3",
            className,
          )}
        >
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          id={id}
          role="note"
          side="top"
          sideOffset={6}
          collisionPadding={12}
          // It never takes the focus, so it has none to give back: that would pull it out of a field, or close a menu
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="z-[70] max-w-72 rounded-lg bg-popover p-3 text-xs leading-5 text-pretty text-popover-foreground shadow-lg ring-1 ring-foreground/15 duration-100 data-open:animate-in data-open:fade-in-0"
        >
          <strong className="mb-0.5 block text-[13px] font-medium">{name}</strong>
          <span className="text-muted-foreground">{text}</span>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
