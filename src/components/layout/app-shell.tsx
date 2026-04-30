"use client";

import { useUiStore } from "@/stores/ui.store";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { Header } from "./header";
import { Sidebar } from "./sidebar";
import { KeyboardShortcutsDialog } from "./keyboard-shortcuts-dialog";

export function AppShell({ children }: { children: React.ReactNode }): React.ReactElement {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      {sidebarOpen && <Sidebar />}
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex flex-1 overflow-hidden">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
      </div>
      <KeyboardShortcutsDialog />
    </div>
  );
}
