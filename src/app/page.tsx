"use client";

import { ColumnModal } from "@/components/column-modal";
import { ErCanvas } from "@/components/er-canvas";
import { RightPanel } from "@/components/right-panel";
import { TablesSidebar } from "@/components/tables-sidebar";
import { TopBar } from "@/components/top-bar";

export default function Home(): React.ReactElement {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden">
      <TopBar />
      <main className="flex flex-1 overflow-hidden">
        <TablesSidebar />
        <ErCanvas />
        <RightPanel />
      </main>
      <ColumnModal />
    </div>
  );
}
