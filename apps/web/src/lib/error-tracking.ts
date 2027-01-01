import * as Sentry from "@sentry/nextjs";
import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import type { ExhaustiveDataCollection } from "@sentry/nextjs";

/**
 * The SDK collects all of this unless told not to. Here that would send
 * passwords, tokens and users' data to a third party. `satisfies` fails the
 * build when an SDK update adds a category, so each one is a decision.
 */
export const COLLECT_NOTHING = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: false, response: false },
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
  hostName: false,
  frameContextLines: 5,
} satisfies ExhaustiveDataCollection;

const withoutQuery = (url: unknown): unknown => (typeof url === "string" ? url.split(/[?#]/)[0] : url);

/** Password reset links carry their token in the query, so no URL keeps its query. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) event.request = { method: event.request.method, url: withoutQuery(event.request.url) as string | undefined };
  delete event.user;
  return event;
}

/** Keeps where the user went and which calls failed; drops console output and typed text. */
export function scrubBreadcrumb(crumb: Breadcrumb): Breadcrumb | null {
  if (crumb.category === "navigation") {
    return { ...crumb, data: { from: withoutQuery(crumb.data?.from), to: withoutQuery(crumb.data?.to) } };
  }
  if (crumb.category === "fetch" || crumb.category === "xhr") {
    const { method, url, status_code } = crumb.data ?? {};
    return { ...crumb, data: { method, url: withoutQuery(url), status_code } };
  }
  return null;
}

/** Used in the browser and on the server. Does nothing without a DSN, as in development and tests. */
export function initErrorTracking(): void {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    dataCollection: COLLECT_NOTHING,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  });
}

const listeners = new Set<(error: unknown) => void>();

/** Also hears of what reportError is given. Returns how to stop. */
export function onErrorReport(listener: (error: unknown) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function reportError(error: unknown): void {
  listeners.forEach((listener) => listener(error));
  Sentry.captureException(error);
}
