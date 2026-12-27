import { waitFor } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GenerationJob } from "@relatrix/contracts";
import { useAuthStore } from "@/stores/auth.store";
import { job, session, shop } from "@/test/fixtures";
import { fail, ok, startServer } from "@/test/server";
import type { GenerationEvent } from "../types";
import { getGenerationTransport, realGenerationTransport, setGenerationTransport } from "./generation-transport";

const { io, socket } = vi.hoisted(() => {
  const handlers: Record<string, (payload?: unknown) => void> = {};
  const socket = {
    handlers,
    on: vi.fn((event: string, handler: (payload?: unknown) => void) => { handlers[event] = handler; }),
    emit: vi.fn(),
    disconnect: vi.fn(),
  };
  return { socket, io: vi.fn<(...args: unknown[]) => typeof socket>(() => socket) };
});
vi.mock("socket.io-client", () => ({ io }));

const server = startServer();
const progress = { jobId: "j1", stage: "generating", tableId: "users", tableName: "Users", totalRowsGenerated: 10, totalRowsEstimated: 20, percentComplete: 45 };

/** Subscribes while the API says the job is in `state`. */
function subscribe(state: Partial<GenerationJob> | Response = {}) {
  server.use(
    http.get("/api/generation/jobs/j1", () => (state instanceof Response ? state.clone() : ok({ ...job(state) })) as never),
    http.get("/api/schemas/s", () => ok({ ...shop() })),
  );
  const events: GenerationEvent[] = [];
  const unsubscribe = realGenerationTransport.subscribe("j1", (e) => events.push(e));
  const types = () => events.map((e) => e.type);
  const connected = () => waitFor(() => expect(socket.handlers.connect).toBeDefined());
  return { events, types, unsubscribe, connected };
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(socket.handlers)) delete socket.handlers[key];
  useAuthStore.getState().setSession(session());
});

describe("realGenerationTransport", () => {
  it("connects with the token and subscribes on every (re)connect", async () => {
    const { connected } = subscribe();
    await connected();
    expect(io).toHaveBeenCalledWith(expect.stringMatching(/\/generation$/), expect.objectContaining({ auth: { token: "access-1" } }));
    socket.handlers.connect();
    socket.handlers.connect();
    expect(socket.emit.mock.calls).toEqual([["subscribe", "j1"], ["subscribe", "j1"]]);
  });

  it("shows a job that is under way, table by table", async () => {
    const { events, types, connected } = subscribe({ rowsGenerated: 0 });
    await connected();
    socket.handlers.progress(progress);
    await waitFor(() => expect(types()).toEqual(["job.started", "progress", "table.completed"]));
    expect(events[0]).toMatchObject({ totalRows: 20, insertOrder: ["users", "orders"], perTable: { users: { tableName: "users", total: 10 } } });
    expect(events[1]).toMatchObject({ tableName: "Users", rowsInTable: 10, totalInTable: 10, rowsOverall: 10, totalOverall: 20 });
    socket.handlers.progress({ ...progress, stage: "seeding", tableId: undefined, tableName: undefined, totalRowsGenerated: 20 });
    await waitFor(() => expect(types().slice(3)).toEqual(["progress", "table.completed"]));
    expect(events.at(-1)).toMatchObject({ tableId: "orders", rows: 10 });
  });

  it("fills in the tables it was too late for", async () => {
    const { events } = subscribe({ rowsGenerated: 10 });
    await waitFor(() => expect(events).toHaveLength(2));
    expect(events[1]).toMatchObject({ type: "table.completed", tableId: "users", rows: 10 });
  });

  it("shows progress even when the job can't be read", async () => {
    const { types, connected } = subscribe(fail(500, "X", "down"));
    await connected();
    socket.handlers.progress(progress);
    await waitFor(() => expect(types()).toEqual(["job.started", "progress"]));
  });

  it("completes with the export details, once", async () => {
    const { events, types, connected } = subscribe({ status: "pending" });
    await connected();
    const exportInfo = { format: "SQL", fileName: "f.sql", fileSizeBytes: 1, downloadUrl: "/d" } as const;
    server.use(http.get("/api/generation/jobs/j1", () => ok({ ...job({ exportInfo }) })));
    socket.handlers.completed({ jobId: "j1", rowsGenerated: 20 });
    socket.handlers.completed({ jobId: "j1", rowsGenerated: 20 });
    socket.handlers.failed({ jobId: "j1", error: "late" });
    await waitFor(() => expect(types()).toEqual(["job.completed"]));
    expect(events[0]).toMatchObject({ totalRows: 20, exportInfo });
  });

  it("completes even if the details cannot be read", async () => {
    const { events, connected } = subscribe(fail(500, "X", "down"));
    await connected();
    socket.handlers.completed({ jobId: "j1", rowsGenerated: 20 });
    await waitFor(() => expect(events).toMatchObject([{ type: "job.completed", exportInfo: undefined }]));
  });

  it("reports a failed job and a refused connection", async () => {
    const failed = subscribe();
    await failed.connected();
    socket.handlers.failed({ jobId: "j1", error: "boom" });
    await waitFor(() => expect(failed.events.at(-1)).toMatchObject({ type: "job.failed", error: { message: "boom" } }));

    delete socket.handlers.connect;
    const refused = subscribe();
    await refused.connected();
    socket.handlers.connect_error(new Error("Invalid or expired token"));
    await waitFor(() => expect(refused.events.at(-1)).toMatchObject({ type: "job.failed", error: { code: "WS_CONNECT_ERROR", message: "Invalid or expired token" } }));
  });

  it.each([
    [{ status: "completed", rowsGenerated: 20, completedAt: job().createdAt }, { type: "job.completed", totalRows: 20 }],
    [{ status: "failed", errorInfo: { code: "E", message: "boom" } }, { type: "job.failed", error: { code: "E" } }],
    [{ status: "failed" }, { type: "job.failed", error: { code: "GENERATION_ERROR" } }],
    [{ status: "cancelled" }, { type: "job.cancelled" }],
  ] as Array<[Partial<GenerationJob>, object]>)("catches up with a job that already ended: %j", async (state, last) => {
    const { events } = subscribe(state);
    await waitFor(() => expect(events).toHaveLength(2));
    expect(events[0]).toMatchObject({ type: "job.started", perTable: { users: { tableName: "users", total: 10 } } });
    expect(events[1]).toMatchObject(last);
  });

  it("catches up without table names when the schema is gone", async () => {
    const { events } = subscribe({ status: "completed", schemaId: null });
    await waitFor(() => expect(events).toHaveLength(2));
  });

  it("goes quiet after unsubscribe", async () => {
    const { events, unsubscribe, connected } = subscribe();
    await connected();
    unsubscribe();
    const before = events.length;
    expect(socket.emit).toHaveBeenCalledWith("unsubscribe", "j1");
    expect(socket.disconnect).toHaveBeenCalled();
    socket.handlers.progress(progress);
    socket.handlers.completed({ jobId: "j1", rowsGenerated: 1 });
    socket.handlers.failed({ jobId: "j1", error: "x" });
    socket.handlers.connect_error(new Error("x"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(events).toHaveLength(before);
  });

  it("never connects when unsubscribed at once (StrictMode)", async () => {
    subscribe().unsubscribe();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(io).not.toHaveBeenCalled();
  });
});

describe("the active transport", () => {
  it("must be set first", () => {
    expect(() => getGenerationTransport()).toThrow("Generation transport not initialized");
    setGenerationTransport(realGenerationTransport);
    expect(getGenerationTransport()).toBe(realGenerationTransport);
  });
});
