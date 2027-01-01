"use client";

import { Dialog } from "radix-ui";
import { useUiStore } from "@/stores/ui.store";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { ConfirmEmailNotice } from "@/features/auth";
import { GenerationWatcher } from "@/features/generation";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { cn } from "@/lib/utils";
import { IS_DEMO } from "@/lib/demo";
import { DemoNotice } from "./demo-notice";
import { Header } from "./header";
import { HeaderToolsProvider } from "./header-tools";
import { SidebarContent } from "./sidebar";
import { KeyboardShortcutsDialog } from "./keyboard-shortcuts-dialog";

export function AppShell({ children }: { children: React.ReactNode }): React.ReactElement {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNav = useUiStore((s) => s.setMobileNav);

  useKeyboardShortcuts([{ combo: "mod+.", handler: toggleSidebar }]);

  return (
    <div className="flex h-dvh w-full overflow-hidden">
      <a
        href="#main"
        className="fixed top-2 left-2 z-[60] -translate-y-16 rounded-md bg-primary-strong px-3 py-2 text-sm font-medium text-white transition-transform focus-visible:translate-y-0"
      >
        Skip to content
      </a>

      {/* Narrow, never gone: every page stays one click away */}
      <aside className={cn("hidden shrink-0 flex-col border-r border-border bg-sidebar lg:flex", sidebarOpen ? "w-64" : "w-14")}>
        <SidebarContent compact={!sidebarOpen} />
      </aside>

      <Dialog.Root open={mobileNavOpen} onOpenChange={setMobileNav}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 duration-200 lg:hidden data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-border bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none duration-200 ease-out-strong lg:hidden data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left"
          >
            <Dialog.Title className="sr-only">Navigation</Dialog.Title>
            <SidebarContent touch onNavigate={() => setMobileNav(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {IS_DEMO && <DemoNotice />}
        <ConfirmEmailNotice />
        <HeaderToolsProvider>
          <Header />
          <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 overflow-hidden outline-none">
            <ErrorBoundary>{children}</ErrorBoundary>
          </main>
        </HeaderToolsProvider>
      </div>
      <KeyboardShortcutsDialog />
      <GenerationWatcher />
    </div>
  );
}
