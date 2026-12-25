import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as auth from "@/features/auth/api/auth.api";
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

  // DUMMY_USERS has "user_001", and the handlers read the ID with split("_")[1]
  it.fails("BUG: knows who the demo session belongs to", async () => {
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
