import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as assistant from "@/features/assistant/api/assistant.api";
import * as integrations from "@/features/integrations/api/integrations.api";
import * as auth from "@/features/auth/api/auth.api";
import * as migrations from "@/features/migration/api/migrations.api";
import * as schemas from "@/features/schemas/api/schemas.api";
import type { GenerationEvent } from "@/features/generation";
import { useAuthStore } from "@/stores/auth.store";
import { startServer } from "@/test/server";
import { getMockDb } from "./db";
import { handlers } from "./handlers";
import { mockGenerationTransport } from "./ws-transport";

startServer(...handlers);

describe("mock API", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().clearSession();
  });

  it("signs the demo user in and refuses a wrong password", async () => {
    await expect(auth.signIn({ email: "demo@relatrix.dev", password: "demo1234" })).resolves.toMatchObject({ data: { user: { name: "Demo User" } } });
    await expect(auth.signIn({ email: "demo@relatrix.dev", password: "nope" })).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  });

  it("edits a schema, and applies the API's own rules", async () => {
    const { data: created } = await schemas.createSchema({ name: "mocked" });
    const { data: withTable } = await schemas.createTable(created.id, { name: "users" });
    expect(withTable.tables[0]).toMatchObject({ name: "users" });
    await expect(schemas.createTable(created.id, { name: "1 bad" })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(schemas.validateSchema(created.id)).resolves.toMatchObject({ data: { valid: true } });
    await schemas.deleteSchema(created.id);
    await expect(schemas.getSchema(created.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("drafts and suggests once an AI service is connected", async () => {
    await expect(assistant.draftSchema({ description: "A gym with members" })).rejects.toMatchObject({ code: "AI_NOT_CONNECTED" });
    await integrations.saveAi({ provider: "openai", apiKey: "sk-0123456789-0123456789" });
    const { data: draft } = await assistant.draftSchema({ description: "A gym with members" });
    const { data: schema } = await schemas.createSchema({ name: draft.name, design: draft.design });
    expect(schema.tables).toHaveLength(5);
    expect(schema.relationships).toHaveLength(4);
    const { data } = await assistant.suggestChanges({ schemaId: schema.id });
    expect(data.suggestions.map((s) => s.change.kind)).toEqual(["table", "column", "index"]);
    await integrations.removeIntegration("ai");
  });

  it("keeps versions, compares with them and with a database, and goes back", async () => {
    const { data: schema } = await schemas.createSchema({ name: "evolving", template: "shop" });
    expect(schema.tables.map((t) => t.name)).toContain("order_items");
    const { data: version } = await schemas.saveVersion(schema.id, { label: "First" });
    const connectionId = getMockDb().connections[0].id;
    const compare = async (against: object) => (await migrations.compareSchema({ schemaId: schema.id, ...against })).data;
    const update = async (allowDataLoss = false) =>
      migrations.updateDatabase({ schemaId: schema.id, connectionId, fingerprint: (await compare({ connectionId })).fingerprint, allowDataLoss });
    await update();
    expect((await compare({ connectionId })).changes).toEqual([]);

    await schemas.deleteTable(schema.id, schema.tables.find((t) => t.name === "payments")!.id);
    expect((await compare({ versionId: version.id })).changes).toMatchObject([{ summary: "Drop table payments", risk: "loses_data" }]);
    await expect(update()).rejects.toMatchObject({ message: expect.stringContaining("deletes data") });
    await update(true);
    await expect(migrations.updateDatabase({ schemaId: schema.id, connectionId, fingerprint: "old" })).rejects.toMatchObject({ code: "CONFLICT" });

    const { data: restored } = await schemas.restoreVersion(schema.id, version.id);
    expect(restored.tables).toHaveLength(schema.tables.length);
    expect((await schemas.listVersions(schema.id)).data.map((v) => v.reason)).toEqual(["restored", "applied", "applied", "saved"]);
  });

  it("imports a database", async () => {
    const { data } = await schemas.importSchema({ connectionId: getMockDb().connections[0].id, name: "found" });
    expect(data.schema.tables.length).toBeGreaterThan(0);
    expect((await schemas.listVersions(data.schema.id)).data).toMatchObject([{ reason: "imported" }]);
  });

  // DUMMY_USERS has "user_001", and the handlers read the ID with split("_")[1]
  it("knows who the demo session belongs to", async () => {
    const { data } = await auth.signIn({ email: "demo@relatrix.dev", password: "demo1234" });
    useAuthStore.getState().setSession(data);
    await expect(auth.getCurrentUser()).resolves.toMatchObject({ data: { name: "Demo User" } });
  });
});

describe("mock generation transport", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function run(jobId: string, ms = 600_000) {
    const events: GenerationEvent[] = [];
    const stop = mockGenerationTransport.subscribe(jobId, (e) => events.push(e));
    return { events, stop, play: () => vi.advanceTimersByTime(ms) };
  }
  function queueJob() {
    const db = getMockDb();
    const schema = db.schemas.find((s) => s.tables.length > 0)!;
    const job = { ...db.jobs[0], id: "job_test", schemaId: schema.id, status: "pending" as const };
    db.jobs.unshift(job);
    return { job, schema };
  }

  it("plays a job from start to finish", () => {
    const { job, schema } = queueJob();
    const { events, play } = run(job.id);
    play();
    expect(events[0].type).toBe("job.started");
    expect(events.at(-1)?.type).toBe("job.completed");
    expect(events.filter((e) => e.type === "table.completed")).toHaveLength(schema.tables.length);
  });

  it("stops when unsubscribed", () => {
    const { events, stop, play } = run(queueJob().job.id);
    stop();
    play();
    expect(events).toEqual([]);
  });

  it("fails an unknown job", () => {
    const { events, play } = run("nope");
    play();
    expect(events).toMatchObject([{ type: "job.failed", error: { code: "NOT_FOUND" } }]);
  });
});
