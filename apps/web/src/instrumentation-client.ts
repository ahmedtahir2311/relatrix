import { initErrorTracking } from "@/lib/error-tracking";

initErrorTracking();

// Zod tries eval to see if it may use it, which the app's security policy refuses
// and reports. This is where z.config() keeps its settings; importing zod here
// would add it to the public pages.
Object.assign(globalThis, { __zod_globalConfig: { jitless: true } });

export { captureRouterTransitionStart as onRouterTransitionStart } from "@sentry/nextjs";
