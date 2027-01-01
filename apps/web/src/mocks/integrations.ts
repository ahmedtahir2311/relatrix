import { http, HttpResponse } from "msw";
import { INTEGRATION_KINDS, saveAiIntegrationSchema, saveEmailIntegrationSchema, saveErrorsIntegrationSchema, saveSandboxIntegrationSchema } from "@relatrix/contracts";
import { getMockDb } from "./db";

const ok = (data: unknown) => HttpResponse.json({ success: true, message: "OK", data });
const fail = (code: string, message: string, status: number) => HttpResponse.json({ success: false, error: { code, message } }, { status });

export const integrationHandlers = [
  http.get("/api/integrations", () => ok(getMockDb().integrations)),
  http.put("/api/integrations/ai", async ({ request }) => {
    const parsed = saveAiIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    getMockDb().integrations.ai = { provider: parsed.data.provider, keyEnd: parsed.data.apiKey.slice(-4), savedAt: new Date().toISOString() };
    return ok(getMockDb().integrations);
  }),
  http.put("/api/integrations/sandbox", async ({ request }) => {
    const parsed = saveSandboxIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const url = new URL(parsed.data.url);
    getMockDb().integrations.sandbox = { host: url.hostname, port: Number(url.port || 5432), username: url.username, ssl: url.searchParams.has("sslmode"), savedAt: new Date().toISOString() };
    return ok(getMockDb().integrations);
  }),
  http.put("/api/integrations/email", async ({ request }) => {
    const parsed = saveEmailIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const { host, port, username, from } = parsed.data;
    getMockDb().integrations.email = { host, port, username, from, savedAt: new Date().toISOString() };
    return ok(getMockDb().integrations);
  }),
  http.put("/api/integrations/errors", async ({ request }) => {
    const parsed = saveErrorsIntegrationSchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const url = new URL(parsed.data.dsn);
    getMockDb().integrations.errors = { host: url.hostname, projectId: url.pathname.split("/").at(-1)!, savedAt: new Date().toISOString() };
    return ok(getMockDb().integrations);
  }),
  http.post("/api/integrations/errors/reports", () => ok({ ok: true })),
  http.delete("/api/integrations/:kind", ({ params }) => {
    const kind = INTEGRATION_KINDS.find((k) => k === params.kind);
    if (!kind) return fail("VALIDATION_ERROR", "Unknown integration", 400);
    const connected = getMockDb().integrations;
    if (!connected[kind]) return fail("NOT_FOUND", "This is not connected", 404);
    connected[kind] = null;
    return ok({ kind });
  }),
];
