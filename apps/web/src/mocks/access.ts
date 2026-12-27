import { http, HttpResponse } from "msw";
import { applyProposal, createAccessKeySchema, decideProposalSchema, type AccessKey, type Proposal } from "@relatrix/contracts";
import { getMockDb } from "./db";

const ok = (data: unknown, meta?: object) => HttpResponse.json({ success: true, message: "OK", data, ...(meta && { meta }) });
const fail = (code: string, message: string, status: number) => HttpResponse.json({ success: false, error: { code, message } }, { status });

const HOUR = 3_600_000;

/** One proposal for each schema that has a table to point at. */
function waitingFor(schemaId: string): Proposal[] {
  const schema = getMockDb().schemas.find((s) => s.id === schemaId);
  const parent = schema?.tables.find((t) => t.columns.filter((c) => c.isPrimaryKey).length === 1);
  if (!schema || !parent || getMockDb().answered.includes(schemaId)) return [];
  const key = parent.columns.find((c) => c.isPrimaryKey)!;
  const type = key.dataType === "SERIAL" ? "INTEGER" : key.dataType;
  const proposal: Proposal = {
    id: `proposal-${schemaId}`, schemaId, from: "Claude Code", status: "pending", decidedAt: null, createdAt: new Date(Date.now() - HOUR).toISOString(),
    summary: `Let people write reviews of ${parent.displayName.toLowerCase()}, with one to five stars.`,
    sql: `CREATE TABLE reviews (\n  id SERIAL PRIMARY KEY,\n  ${parent.name}_id ${type} NOT NULL REFERENCES ${parent.name} (${key.name}) ON DELETE CASCADE,\n  stars INTEGER NOT NULL,\n  body TEXT,\n  created_at TIMESTAMP NOT NULL DEFAULT now()\n);`,
    fakeData: [{ table: "reviews", column: "body", values: null, provider: "lorem.paragraph" }],
  };
  return applyProposal(schema, proposal).changed ? [proposal] : [];
}

export const accessHandlers = [
  http.get("/api/access-keys", () => ok(getMockDb().accessKeys)),
  http.post("/api/access-keys", async ({ request }) => {
    const parsed = createAccessKeySchema.safeParse(await request.json());
    if (!parsed.success) return fail("VALIDATION_ERROR", parsed.error.issues[0].message, 400);
    const { name, schemaIds, connectionIds, expiresInDays, canPropose, canGenerate } = parsed.data;
    const db = getMockDb();
    const key: AccessKey = {
      id: crypto.randomUUID(), name, keyEnd: "mple", status: "active", canPropose, canGenerate, lastUsedAt: null, createdAt: new Date().toISOString(),
      schemas: schemaIds && db.schemas.filter((s) => schemaIds.includes(s.id)).map((s) => ({ id: s.id, name: s.name })),
      connections: db.connections.filter((c) => connectionIds.includes(c.id)).map((c) => ({ id: c.id, name: c.name })),
      expiresAt: expiresInDays && new Date(Date.now() + expiresInDays * 24 * HOUR).toISOString(),
    };
    db.accessKeys.unshift(key);
    const log = db.accessLog;
    if (log.length === 0) {
      log.push(
        { id: "2", keyName: "Claude Code", tool: "propose_change", detail: "Let people write reviews", ok: true, createdAt: new Date(Date.now() - HOUR).toISOString() },
        { id: "1", keyName: "Claude Code", tool: "get_schema", detail: "You can’t use that schema.", ok: false, createdAt: new Date(Date.now() - HOUR).toISOString() },
      );
    }
    return ok({ ...key, key: "rlx_this-is-sample-data-so-the-key-opens-nothing-exa-mple" });
  }),
  http.get("/api/access-keys/log", () => {
    const log = getMockDb().accessLog;
    return ok(log, { total: log.length, offset: 0, limit: 20 });
  }),
  http.delete("/api/access-keys/:id", ({ params }) => {
    const keys = getMockDb().accessKeys;
    const at = keys.findIndex((k) => k.id === params.id);
    if (at === -1) return fail("NOT_FOUND", "Key not found", 404);
    keys.splice(at, 1);
    return ok({ id: params.id });
  }),
  http.get("/api/schemas/:id/proposals", ({ params }) => ok(waitingFor(String(params.id)))),
  http.post("/api/proposals/:id/decision", async ({ params, request }) => {
    const { accept } = decideProposalSchema.parse(await request.json());
    const schemaId = String(params.id).replace("proposal-", "");
    if (getMockDb().answered.includes(schemaId)) return fail("CONFLICT", "This proposal already has an answer", 409);
    getMockDb().answered.push(schemaId);
    return ok({ id: params.id, schemaId, status: accept ? "accepted" : "refused", decidedAt: new Date().toISOString() });
  }),
];
