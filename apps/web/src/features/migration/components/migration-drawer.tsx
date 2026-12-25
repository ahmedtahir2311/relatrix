"use client";

import { SideDrawer } from "@/components/ui/side-drawer";
import { MigrationPanel } from "./migration-panel";
import type { Schema } from "@relatrix/contracts";

interface Props {
  schema: Schema;
  open: boolean;
  onClose: () => void;
}

export function MigrationDrawer({ schema, open, onClose }: Props): React.ReactElement {
  return (
    <SideDrawer title="Migrate schema" open={open} onClose={onClose}>
      <MigrationPanel schema={schema} />
    </SideDrawer>
  );
}
