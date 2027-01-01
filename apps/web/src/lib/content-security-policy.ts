/**
 * What a page may load and talk to, so that a script someone smuggles in can't
 * run, or at least can't send the session anywhere.
 *
 * With a nonce, only scripts that carry it run. That needs a page made for each
 * request, so the public pages, which are built once and show nothing a user
 * typed, allow inline scripts instead.
 */
export function contentSecurityPolicy(nonce?: string): string {
  const isDev = process.env.NODE_ENV === "development";
  const scripts = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : "'unsafe-inline'";
  return Object.entries({
    "default-src": "'self'",
    // React rebuilds server errors with eval, in development only
    "script-src": `'self' ${scripts}${isDev ? " 'unsafe-eval'" : ""}`,
    // Components set positions and colours in style attributes, which take no nonce
    "style-src": "'self' 'unsafe-inline'",
    "img-src": "'self' data: blob:",
    "font-src": "'self'",
    "connect-src": ["'self'", ...connections()].join(" "),
    "worker-src": "'self' blob:",
    "object-src": "'none'",
    "base-uri": "'none'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  }).map(([name, value]) => `${name} ${value}`).join("; ");
}

/** The API, its WebSocket and error tracking, where they are on another address. The demo has only the last. */
function connections(): string[] {
  // Not IS_DEMO: next.config.ts loads this file, and can't follow its imports
  const isDemo = process.env.NEXT_PUBLIC_ENABLE_MOCKS === "true";
  const api = isDemo ? undefined : process.env.NEXT_PUBLIC_API_URL ?? "/api";
  const socket = isDemo ? undefined : process.env.NEXT_PUBLIC_WS_URL ?? "http://localhost:3001";
  const found = new Set<string>();
  for (const address of [api, socket, process.env.NEXT_PUBLIC_SENTRY_DSN]) {
    // An address without a host is on this site
    if (address && URL.canParse(address)) found.add(new URL(address).origin);
  }
  // Socket.IO starts over HTTP and moves to a WebSocket
  if (socket && URL.canParse(socket)) found.add(new URL(socket).origin.replace(/^http/, "ws"));
  return [...found];
}
