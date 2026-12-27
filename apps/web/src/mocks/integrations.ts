import { http, HttpResponse } from "msw";
import { saveAiIntegrationSchema, saveSandboxIntegrationSchema, type Integrations } from "@relatrix/contracts";

export const connected: Integrations = { ai: null, sandbox: null, server: { sandbox: true, email: false, errorTracking: false } };
const ok = (data: unknown) => HttpResponse.json({ success: true, message: "OK", data });
const fail = (code: string, message: string, status: number) => HttpResponse.json({ success: false, error: { code, message } }, { status });

export const integrationHandlers = [
  http.get("/api/integrations", () => ok(connected)),
  http.put("/api/integrations/ai", async ({ request }) => {
    const parsed = saveAiIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    connected.ai = { provider: parsed.data.provider, keyEnd: parsed.data.apiKey.slice(-4), savedAt: new Date().toISOString() };
    return ok(connected);
  }),
  http.put("/api/integrations/sandbox", async ({ request }) => {
    const parsed = saveSandboxIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const url = new URL(parsed.data.url);
    connected.sandbox = { host: url.hostname, port: Number(url.port || 5432), username: url.username, ssl: url.searchParams.has("sslmode"), savedAt: new Date().toISOString() };
    return ok(connected);
  }),
  http.delete("/api/integrations/:kind", ({ params }) => {
    const kind = params.kind === "ai" ? "ai" : "sandbox";
    if (!connected[kind]) return fail("NOT_FOUND", "This is not connected", 404);
    connected[kind] = null;
    return ok({ kind });
  }),
];
