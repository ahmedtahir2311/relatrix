"use client";

import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/api/client";
import { setGenerationTransport } from "@/api/ws";
import { mockGenerationTransport } from "@/mocks/ws-transport";

setGenerationTransport(mockGenerationTransport);

async function startMocks(): Promise<void> {
  const { worker } = await import("@/mocks/browser");
  await worker.start({
    onUnhandledRequest: "bypass",
    serviceWorker: { url: "/mockServiceWorker.js" },
  });
}

export function Providers({ children }: { children: React.ReactNode }): React.ReactElement {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void startMocks().finally(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={150}>
        {ready ? children : <BootSplash />}
        <Toaster theme="dark" position="bottom-right" />
        {process.env.NODE_ENV === "development" && (
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
        )}
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function BootSplash(): React.ReactElement {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" />
        <span className="text-xs uppercase tracking-wider">Initializing Relatrix…</span>
      </div>
    </div>
  );
}
