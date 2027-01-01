import { NextResponse, type NextRequest } from "next/server";
import { contentSecurityPolicy } from "@/lib/content-security-policy";

/** Gives each page of the app a nonce of its own. Next.js reads it from the request's policy and puts it on its scripts. */
export function proxy(request: NextRequest): NextResponse {
  const policy = contentSecurityPolicy(btoa(crypto.randomUUID()));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

// Every folder in app/(product), which proxy.test.ts checks. Next.js reads this
// without running it, so it has to be written out
export const config = {
  matcher: [
    {
      source: "/(account|confirm-email|connections|dashboard|forgot-password|generations|integrations|lab|recipes|reset-password|schemas|sign-in|sign-up|sql)/:path*",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
