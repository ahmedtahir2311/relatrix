"use client";

import { createContext, use, useState } from "react";
import { createPortal } from "react-dom";

const SlotContext = createContext<{ slot: HTMLElement | null; setSlot: (el: HTMLElement | null) => void } | null>(null);

export function HeaderToolsProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return <SlotContext value={{ slot, setSlot }}>{children}</SlotContext>;
}

/** Where a page's tools appear in the header. On narrow screens they get a row of their own. */
export function HeaderToolsSlot(): React.ReactElement {
  const context = use(SlotContext);
  return <div ref={context?.setSlot} className="flex items-center empty:hidden max-lg:order-last max-lg:-mx-2 max-lg:h-12 max-lg:w-[calc(100%+1rem)] max-lg:border-t max-lg:border-border max-lg:px-2 sm:max-lg:-mx-4 sm:max-lg:w-[calc(100%+2rem)] sm:max-lg:px-4" />;
}

/** Puts the tools of a page in the header, so that it needs no second bar. */
export function HeaderTools({ children }: { children: React.ReactNode }): React.ReactNode {
  const context = use(SlotContext);
  // Outside the app shell there is no header to go to
  if (!context) return children;
  return context.slot && createPortal(children, context.slot);
}
