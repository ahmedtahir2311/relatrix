"use client";

import { SideDrawer } from "@/components/ui/side-drawer";
import { GenerationPanel } from "./generation-panel";
import type { Schema } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
}

export function GenerationDrawer({ schema, open, onClose }: Props): React.ReactElement {
  return (
    <SideDrawer title="Generate dataset" open={open} onClose={onClose}>
      <GenerationPanel schema={schema} />
    </SideDrawer>
  );
}
