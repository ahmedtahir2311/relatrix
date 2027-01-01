"use client";

import { useEffect } from "react";
import { onErrorReport } from "@/lib/error-tracking";
import { reportCrash } from "../api/integrations.api";
import { useIntegrations } from "./use-integrations";

/** A page that keeps failing says the same thing over and over. */
const MAX_PER_VISIT = 10;

/** Links with a token carry it in the query, and a stack names the files it ran. */
const withoutQueries = (text: string): string => text.replace(/(https?:\/\/[^\s?#)]+)[?#][^\s:)]*/g, "$1");

/** Passes crashes in the browser on to the error tracking the user connected, if any. */
export function useCrashReports(): void {
  const isConnected = Boolean(useIntegrations().data?.errors);

  useEffect(() => {
    if (!isConnected) return;
    const seen = new Set<string>();
    const report = (error: unknown): void => {
      // A refused API call is an answer, not a crash
      if (!(error instanceof Error)) return;
      const message = withoutQueries(error.message).slice(0, 2000);
      if (seen.has(message) || seen.size >= MAX_PER_VISIT) return;
      seen.add(message);
      void reportCrash({
        name: (error.name || "Error").slice(0, 100),
        message,
        stack: error.stack && withoutQueries(error.stack).slice(0, 10_000),
        page: window.location.pathname.slice(0, 500),
      });
    };
    const onError = (e: ErrorEvent): void => report(e.error);
    const onRejection = (e: PromiseRejectionEvent): void => report(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    const stop = onErrorReport(report);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      stop();
    };
  }, [isConnected]);
}
