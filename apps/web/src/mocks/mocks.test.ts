import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as assistant from "@/features/assistant/api/assistant.api";
import * as generations from "@/features/generation/api/generations.api";
import * as integrations from "@/features/integrations/api/integrations.api";
import * as auth from "@/features/auth/api/auth.api";
import * as migrations from "@/features/migration/api/migrations.api";
import * as schemas from "@/features/schemas/api/schemas.api";
import type { GenerationEvent } from "@/features/generation";
import { useAuthStore } from "@/stores/auth.store";
import { startServer } from "@/test/server";
import { Blob as NodeBlob } from "node:buffer";
import { unzipSync } from "fflate";
import { buildSample, type StartGenerationRequest } from "@relatrix/contracts";
import { DEMO_STORAGE_KEY } from "@/lib/demo";
import { forgetMockDb, getMockDb, PASSWORDS, saveMockDb } from "./db";
import { resultOf } from "./generation";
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

  it("deletes an account by starting over", async () => {
    await auth.signIn({ email: "demo@relatrix.dev", password: "demo1234" }).then((r) => useAuthStore.getState().setSession(r.data));
    await expect(auth.updateProfile({ email: "x@example.com", currentPassword: "nope" })).rejects.toMatchObject({ message: "This is not your password" });
    await schemas.createSchema({ name: "mine_alone" });
    await expect(auth.deleteAccount({ password: "nope" })).rejects.toMatchObject({ message: "This is not your password" });
    await auth.deleteAccount({ password: "demo1234" });
    expect(getMockDb().schemas.map((s) => s.name)).not.toContain("mine_alone");
    await expect(auth.signIn({ email: "demo@relatrix.dev", password: "demo1234" })).resolves.toMatchObject({ data: { user: { mustConfirmEmail: false } } });
    await expect(auth.confirmEmail({ token: "x" })).rejects.toMatchObject({ message: expect.stringContaining("sends no email") });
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
    const { data: schema } = await schemas.createSchema({ name: "evolving", design: buildSample("shop") });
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

describe("the demo's store", () => {
  it("is still there on the next visit, without passwords", async () => {
    await auth.signUp({ name: "Test Person", email: "kept@example.com", password: "my-real-password" });
    const { data: schema } = await schemas.createSchema({ name: "kept", design: buildSample("shop") });
    await integrations.saveAi({ provider: "openai", apiKey: "sk-0123456789-0123456789" });
    saveMockDb();
    const stored = localStorage.getItem(DEMO_STORAGE_KEY)!;
    expect(stored).not.toContain("my-real-password");
    expect(stored).not.toContain("0123456789-0123456789");

    // What a reload does
    forgetMockDb();
    PASSWORDS.clear();
    await expect(schemas.getSchema(schema.id)).resolves.toMatchObject({ data: { name: "kept" } });
    await expect(auth.signIn({ email: "kept@example.com", password: "anything" })).resolves.toMatchObject({ data: { user: { name: "Test Person" } } });

    localStorage.removeItem(DEMO_STORAGE_KEY);
    forgetMockDb();
    await expect(schemas.getSchema(schema.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("starts with sample data when what is stored can't be read", () => {
    localStorage.setItem(DEMO_STORAGE_KEY, "{broken");
    forgetMockDb();
    expect(getMockDb().schemas.length).toBeGreaterThan(0);
  });
});

describe("generating in the demo", () => {
  beforeEach(() => {
    localStorage.clear();
    forgetMockDb();
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    // jsdom's own can't hold bytes that were made outside it
    vi.stubGlobal("Blob", NodeBlob);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function follow(jobId: string) {
    const events: GenerationEvent[] = [];
    const stop = mockGenerationTransport.subscribe(jobId, (e) => events.push(e));
    const play = async () => {
      for (let i = 0; i < 5; i++) {
        await vi.advanceTimersByTimeAsync(60_000);
        await vi.dynamicImportSettled();
      }
    };
    return { events, stop, play };
  }
  const shop = async () => (await schemas.createSchema({ name: "my_shop", design: buildSample("shop") })).data;
  const start = async (extra: Partial<StartGenerationRequest> = {}) => {
    const schema = await shop();
    const tableRowCounts = Object.fromEntries(schema.tables.map((t) => [t.id, 30]));
    const { data: job } = await generations.startGeneration({ schemaId: schema.id, tableRowCounts, exportFormat: "SQL", seed: 5, ...extra });
    return { schema, job };
  };

  it("makes real rows, and the same file again after a reload", async () => {
    const { schema, job } = await start();
    const { events, play } = follow(job.id);
    await play();
    expect(events[0].type).toBe("job.started");
    expect(events.filter((e) => e.type === "table.completed")).toHaveLength(schema.tables.length);
    expect(events.at(-1)).toMatchObject({ type: "job.completed", exportInfo: { fileName: expect.stringMatching(/^my_shop_.*\.sql$/) } });

    const { data: done } = await generations.getGeneration(job.id);
    const sql = await (await generations.downloadExport(job.id)).text();
    expect(done).toMatchObject({ status: "completed", exportInfo: { fileSizeBytes: new Blob([sql]).size } });
    expect(sql).toMatch(/INSERT INTO "customers"[^;]*@/);
    expect(sql.trimEnd()).toMatch(/COMMIT;$/);

    // Changing the design doesn't change the file of an old job
    await schemas.deleteTable(schema.id, schema.tables[0].id);
    saveMockDb();
    forgetMockDb();
    const other = await start({ exportFormat: "CSV" });
    // Not through the API: jsdom's requests turn bytes into text
    const { file: zip } = await resultOf(await finished(other.job.id));
    expect(Object.keys(unzipSync(new Uint8Array(await zip.arrayBuffer())))).toContain("customers.csv");
    const again = await (await generations.downloadExport(job.id)).text();
    // The first line says when it was written
    expect(again.split("\n").slice(1)).toEqual(sql.split("\n").slice(1));
  });

  async function finished(id: string) {
    await follow(id).play();
    return (await generations.getGeneration(id)).data;
  }

  it("shows a finished job at once", async () => {
    const { job } = await start({ exportFormat: "JSON" });
    await finished(job.id);
    const { events, play } = follow(job.id);
    await play();
    expect(events.map((e) => e.type)).toEqual(["job.started", "job.completed"]);
  });

  it("reports on difficult rows", async () => {
    const { job } = await start({ difficult: 20 });
    await finished(job.id);
    const { data: report } = await generations.getReport(job.id);
    expect(report.difficultTotal).toBeGreaterThan(5);
    expect(report.refusals.length).toBeGreaterThan(0);
  });

  it("stops when cancelled, and says nothing after unsubscribing", async () => {
    const { job } = await start();
    const { events, play } = follow(job.id);
    await vi.advanceTimersByTimeAsync(300);
    await generations.cancelGeneration(job.id);
    await play();
    expect(events.at(-1)?.type).toBe("job.cancelled");
    expect((await generations.getGeneration(job.id)).data.exportInfo).toBeNull();

    const silent = follow((await start()).job.id);
    silent.stop();
    await silent.play();
    expect(silent.events).toEqual([]);
  });

  it("fails an unknown job", async () => {
    const { events, play } = follow("nope");
    await play();
    expect(events).toMatchObject([{ type: "job.failed", error: { code: "NOT_FOUND" } }]);
  });

  it("exports the design as real code", async () => {
    const schema = await shop();
    const { data: files } = await schemas.getSchemaCode(schema.id, { format: "dbml", dialect: "postgresql" });
    expect(files[0].content).toContain('Table "customers"');
  });
});
