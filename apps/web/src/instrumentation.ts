import { initErrorTracking } from "@/lib/error-tracking";

export function register(): void {
  initErrorTracking();
}

export { captureRequestError as onRequestError } from "@sentry/nextjs";
