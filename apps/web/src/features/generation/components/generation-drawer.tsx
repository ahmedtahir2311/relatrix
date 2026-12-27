"use client";

import { useEffect, useRef } from "react";
import { SideDrawer } from "@/components/ui/side-drawer";
import { GenerationPanel } from "./generation-panel";
import type { Schema } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  /** Start at this table's number of rows. */
  tableId?: string | null;
  open: boolean;
  onClose: () => void;
}

export function GenerationDrawer({ schema, tableId, open, onClose }: Props): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);

  // After the drawer has put the focus on itself
  useEffect(() => {
    if (open && tableId) ref.current?.querySelector<HTMLInputElement>(`[data-table="${tableId}"] input`)?.focus();
  }, [open, tableId]);

  return (
    <SideDrawer title="Generate dataset" open={open} onClose={onClose}>
      <div ref={ref}><GenerationPanel schema={schema} /></div>
    </SideDrawer>
  );
}
