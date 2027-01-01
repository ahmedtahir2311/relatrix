import * as Sentry from '@sentry/nestjs';
import type { ErrorEvent, ExhaustiveDataCollection } from '@sentry/nestjs';

/**
 * Something outside Relatrix went wrong, such as the user's own database
 * refusing our SQL. The user is told; error tracking is not, because the text
 * can quote their data.
 */
export class ExpectedError extends Error {}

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

/** A second line of defence: whatever an integration adds, no request data leaves. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    event.request = { method: event.request.method, url: event.request.url?.split('?')[0] };
  }
  delete event.user;
  // Log lines and outgoing calls, which can name users' hosts
  delete event.breadcrumbs;
  return event;
}

/** Does nothing without a DSN, as in development and tests. */
export function initErrorTracking(options: { dsn?: string; environment: string }): void {
  if (!options.dsn) return;
  Sentry.init({
    ...options,
    dataCollection: COLLECT_NOTHING,
    beforeSend: scrubEvent,
  });
}

/** Something that went wrong for one user, in words they may see. */
export interface UserError {
  type: string;
  message: string;
  /** The page, route or job it happened in. */
  where: string;
  stack?: string;
  level?: 'error' | 'info';
}

let tellUser: ((userId: string, error: UserError) => void) | undefined;

/** Set by the module that knows what users connected, which this folder can't import. */
export function onUserError(listener: typeof tellUser): void {
  tellUser = listener;
}

/**
 * For the error tracking a user connected themselves. Unlike ours it gets what
 * their own database said, and never more than the app already showed them.
 */
export function reportToUser(userId: string, error: UserError): void {
  tellUser?.(userId, error);
}

export function reportError(error: unknown): void {
  if (error instanceof ExpectedError) return;
  Sentry.captureException(error);
}
