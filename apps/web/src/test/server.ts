import { http, HttpResponse, type HttpHandler, type JsonBodyType } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";
import type { PaginationMeta } from "@relatrix/contracts";

/** A fake API for one test file. Requests with no handler fail the test. */
export function startServer(...handlers: HttpHandler[]) {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}

export const ok = (data: JsonBodyType, meta?: PaginationMeta) =>
  HttpResponse.json({ success: true, message: "ok", data, ...(meta && { meta }) } as JsonBodyType);

export const fail = (status: number, code: string, message: string) =>
  HttpResponse.json({ success: false, error: { code, message } }, { status });

export interface RecordedCall {
  method: string;
  path: string;
  body: unknown;
  token: string | null;
}

/** Answers every API request with `reply` and records what was asked. */
export function recordCalls(reply: (call: RecordedCall) => Response = () => ok(null)) {
  const calls: RecordedCall[] = [];
  const handler = http.all("/api/*", async ({ request }) => {
    const url = new URL(request.url);
    const text = await request.text();
    const call: RecordedCall = {
      method: request.method,
      path: url.pathname.replace(/^\/api/, "") + url.search,
      body: text ? JSON.parse(text) : undefined,
      token: request.headers.get("authorization")?.replace("Bearer ", "") ?? null,
    };
    calls.push(call);
    return reply(call);
  });
  return { calls, handler };
}
