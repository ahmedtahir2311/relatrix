import { initErrorTracking } from "@/lib/error-tracking";

initErrorTracking();

export { captureRouterTransitionStart as onRouterTransitionStart } from "@sentry/nextjs";
