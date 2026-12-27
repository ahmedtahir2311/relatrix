"use client";

import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/lib/api-client";
import { realGenerationTransport, setGenerationTransport } from "@/features/generation";
import { mockGenerationTransport } from "@/mocks/ws-transport";

// Only when asked for: a build that forgot the variable must not show made-up data
const ENABLE_MOCKS = process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true";

// Set the transport before any component mounts
setGenerationTransport(
  ENABLE_MOCKS ? mockGenerationTransport : realGenerationTransport,
);

let mocksStarted: Promise<void> | null = null;

async function startMocks(): Promise<void> {
  const { worker } = await import("@/mocks/browser");
  await worker.start({
    onUnhandledRequest: "bypass",
    serviceWorker: { url: "/mockServiceWorker.js" },
  });
}

export function Providers({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [ready, setReady] = useState(!ENABLE_MOCKS); // skip splash when mocks are off

  useEffect(() => {
    if (!ENABLE_MOCKS) return;
    let cancelled = false;
    // Once per page: StrictMode runs effects twice and MSW refuses a second start
    mocksStarted ??= startMocks();
    void mocksStarted.finally(() => {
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
        <Toaster theme='dark' position='bottom-right' />
        {process.env.NODE_ENV === "development" && (
          <ReactQueryDevtools
            initialIsOpen={false}
            buttonPosition='bottom-right'
          />
        )}
      </TooltipProvider>
    </QueryClientProvider>
  );
}

function BootSplash(): React.ReactElement {
  return (
    <div className='flex h-dvh w-full items-center justify-center bg-background'>
      <div className='flex flex-col items-center gap-3 text-muted-foreground'>
        <div className='h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary' />
        <span className='text-xs' role='status'>
          Initializing Relatrix…
        </span>
      </div>
    </div>
  );
}
