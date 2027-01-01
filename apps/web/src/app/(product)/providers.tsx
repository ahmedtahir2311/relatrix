"use client";

import { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { queryClient } from "@/lib/api-client";
import { IS_DEMO } from "@/lib/demo";
import { realGenerationTransport, setGenerationTransport } from "@/features/generation";
import { mockGenerationTransport } from "@/mocks/ws-transport";

// Set the transport before any component mounts
setGenerationTransport(
  IS_DEMO ? mockGenerationTransport : realGenerationTransport,
);

let mocksStarted: Promise<void> | null = null;

async function startMocks(): Promise<void> {
  const { answerInPage } = await import("@/mocks/in-page");
  answerInPage();
}

export function Providers({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [ready, setReady] = useState(!IS_DEMO); // skip splash outside the demo
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!IS_DEMO) return;
    let cancelled = false;
    // Once per page: StrictMode runs effects twice
    mocksStarted ??= startMocks();
    void mocksStarted.then(
      () => !cancelled && setReady(true),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={150}>
        {ready ? children : failed ? <DemoFailed /> : <BootSplash />}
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

/** The sample data is a file of its own, which can fail to load. */
function DemoFailed(): React.ReactElement {
  return (
    <div className='flex h-dvh w-full flex-col items-center justify-center gap-2 bg-background px-6 text-center'>
      <h1 className='text-lg font-semibold'>The demo didn’t start</h1>
      <p className='max-w-sm text-sm text-pretty text-muted-foreground'>
        Its sample data didn’t load. Check your connection, then reload the page.
      </p>
    </div>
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
