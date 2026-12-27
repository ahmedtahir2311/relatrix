import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LabRun, LiveReport, QueriesReport, RehearsalReport, TenantsReport } from "@relatrix/contracts";
import { connection, shop } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { useLabStore } from "../stores/lab.store";
import { LabView } from "./lab-view";
import { formatMs } from "./reports/parts";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
beforeEach(() => {
  vi.clearAllMocks();
  useLabStore.getState().setQueries([""]);
});

const run = (overrides: Partial<LabRun> = {}): LabRun => ({
  id: "r1", kind: "live", schemaId: "s", schemaName: "shop", status: "completed", progress: { percent: 100, message: "Done" }, report: null, error: null,
  config: { kind: "live", schemaId: "s", connectionId: "c1", minutes: 5, speed: 3600, rowsPerMinute: 120, rhythm: "business", seed: 1 },
  createdAt: new Date().toISOString(), finishedAt: null, ...overrides,
});
const live = (overrides: Partial<LiveReport> = {}): LiveReport => ({ kind: "live", inserted: 12, updated: 3, refused: 0, firstError: null, clock: "2026-06-05T12:00:00.000Z", recent: ["orders 5: shipped"], rewound: false, ...overrides });

function open(view: React.ReactElement, options: { runs?: LabRun[]; sandbox?: boolean; reply?: (c: RecordedCall) => Response | undefined } = {}) {
  const { runs = [], sandbox = true, reply } = options;
  const { calls, handler } = recordCalls((c) => {
    const custom = reply?.(c);
    if (custom) return custom;
    if (c.path.startsWith("/connections")) return ok([connection(), connection({ id: "m1", name: "Other", dialect: "mysql" })]);
    if (c.path === "/lab") return ok({ sandbox });
    if (c.path === "/schemas/s") return ok({ ...shop() });
    if (c.path.startsWith("/schemas/s/versions")) return ok([{ id: "v1", version: 1, reason: "saved", label: "First", tableCount: 2, createdAt: new Date().toISOString() }]);
    if (c.path.startsWith("/schemas")) return ok([{ id: "s", name: "shop", description: null, version: 1, createdAt: "", updatedAt: new Date().toISOString(), tableCount: 2, relationshipCount: 1 }]);
    if (c.method === "GET" && c.path.startsWith("/lab/runs?")) return ok(runs as never);
    if (c.method === "GET") return ok(runs.find((r) => c.path === `/lab/runs/${r.id}`) as never);
    return ok(run({ id: "new" }) as never);
  });
  server.use(handler);
  renderUi(view);
  return () => calls.filter((c) => c.method === "POST");
}

describe("starting a run", () => {
  it("rehearses for a PostgreSQL database, or from a version", async () => {
    const posts = open(<LabView />);
    fireEvent.click(await screen.findByRole("button", { name: "Rehearse the update" }));
    expect(await screen.findByText("Select a connection")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    const database = screen.getAllByRole("combobox")[2];
    fireEvent.keyDown(database, { key: "ArrowDown" });
    expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual([expect.stringContaining("Local")]);
    fireEvent.keyDown(screen.getByRole("option"), { key: "Enter" });
    click("Rehearse the update");
    await waitFor(() => expect(posts()[0]?.body).toEqual({ kind: "rehearsal", schemaId: "s", checkRows: true, connectionId: "c1" }));

    await choose(screen.getAllByRole("combobox")[1], /kept version/);
    await waitFor(() => expect(screen.getAllByRole("combobox")[2]).toHaveTextContent("Choose a version"));
    await choose(screen.getAllByRole("combobox")[2], "First");
    click("Rehearse the update");
    await waitFor(() => expect(posts()[1]?.body).toMatchObject({ versionId: "v1", rows: 100_000 }));
  });

  it("tests the queries that were written, and those from the SQL editor", async () => {
    useLabStore.getState().addQuery("SELECT 1");
    useLabStore.getState().addQuery("SELECT 1");
    const posts = open(<LabView startKind="queries" />);
    expect(await screen.findByDisplayValue("SELECT 1")).toBeInTheDocument();
    click("Add a query");
    fireEvent.change(screen.getByLabelText("Query 2"), { target: { value: " SELECT 2 " } });
    click("Test the queries");
    await waitFor(() => expect(posts()[0]?.body).toEqual({ kind: "queries", schemaId: "s", queries: ["SELECT 1", "SELECT 2"], rows: 1000 }));
    click("Remove query 1");
    fireEvent.change(screen.getByLabelText("Query"), { target: { value: " " } });
    click("Test the queries");
    expect(await screen.findByText("Write a query")).toBeInTheDocument();
  });

  it("checks tenants with pasted policies", async () => {
    const posts = open(<LabView startKind="tenants" />);
    fireEvent.click(await screen.findByRole("button", { name: "Check for leaks" }));
    expect(await screen.findByText("Choose the table of tenants")).toBeInTheDocument();
    await choose(screen.getAllByRole("combobox")[1], "users");
    fireEvent.change(screen.getByLabelText(/Policies as SQL/), { target: { value: "CREATE POLICY x" } });
    click("Check for leaks");
    await waitFor(() => expect(posts()[0]?.body).toEqual({ kind: "tenants", schemaId: "s", tenantTableId: "users", identity: "setting", settingName: "app.tenant_id", policies: "CREATE POLICY x" }));
  });

  it("starts live data in any database", async () => {
    const posts = open(<LabView startKind="live" />, { sandbox: false });
    await waitFor(() => expect(screen.getAllByRole("combobox")[1]).toHaveTextContent("Select a saved connection"));
    await choose(screen.getAllByRole("combobox")[1], /Other/);
    click("Bring it to life");
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ kind: "live", connectionId: "m1", minutes: 5, speed: 3600, rhythm: "business", seed: 1 }));
  });

  it("says when the server has no sandbox, and when a start is refused", async () => {
    open(<LabView />, { sandbox: false });
    expect(await screen.findByRole("link", { name: "Integrations" })).toHaveAttribute("href", "/integrations");
    expect(screen.queryByRole("button", { name: "Rehearse the update" })).not.toBeInTheDocument();
  });

  it("reports a refused start", async () => {
    useLabStore.getState().setQueries(["SELECT 1"]);
    open(<LabView startKind="queries" />, { reply: (c) => (c.method === "POST" ? fail(409, "CONFLICT", "still going") : undefined) });
    fireEvent.click(await screen.findByRole("button", { name: "Test the queries" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t start it", { description: "still going" }));
  });
});

describe("a run", () => {
  it("shows its progress and can be stopped", async () => {
    const posts = open(<LabView startKind="live" />, { runs: [run({ status: "running", progress: { percent: 40, message: "Running" }, report: live() })] });
    expect(await screen.findByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(screen.getByText("orders 5: shipped")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Take the rows out" })).not.toBeInTheDocument();
    click("Stop");
    await waitFor(() => expect(posts()[0]?.path).toBe("/lab/runs/r1/stop"));
  });

  it("takes its rows out after a yes", async () => {
    const posts = open(<LabView startKind="live" />, { runs: [run({ report: live() })], reply: (c) => (c.path.endsWith("rewind") ? ok(run({ report: live({ rewound: true }) }) as never) : undefined) });
    fireEvent.click(await screen.findByRole("button", { name: "Take the rows out" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("12 rows");
    expect(posts()).toHaveLength(0);
    click("Take them out");
    expect(await screen.findByText(/taken out again/)).toBeInTheDocument();
  });

  it("replays from a clean start", async () => {
    const posts = open(<LabView startKind="live" />, { runs: [run({ report: live() })], reply: (c) => (c.path.endsWith("rewind") ? ok(run({ report: live({ rewound: true }) }) as never) : undefined) });
    fireEvent.click(await screen.findByRole("button", { name: "Replay" }));
    await waitFor(() => expect(posts().map((c) => c.path)).toEqual(["/lab/runs/r1/rewind", "/lab/runs"]));
    expect(posts()[1].body).toMatchObject({ kind: "live", seed: 1 });
  });

  it("does not replay when the rows could not be taken out", async () => {
    const posts = open(<LabView startKind="live" />, { runs: [run({ report: live() })], reply: (c) => (c.path.endsWith("rewind") ? fail(400, "X", "in use") : undefined) });
    fireEvent.click(await screen.findByRole("button", { name: "Replay" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t take the rows out", { description: "in use" }));
    expect(posts()).toHaveLength(1);
  });

  it("says why it failed, and lists earlier runs", async () => {
    open(<LabView startKind="live" />, { runs: [run({ status: "failed", error: "Create the tables first" }), run({ id: "r0", report: live({ inserted: 99 }) })] });
    expect(await screen.findByRole("alert")).toHaveTextContent("Create the tables first");
    fireEvent.click(within(screen.getByRole("navigation", { name: "Earlier runs" })).getAllByRole("button")[1]);
    expect(await screen.findByText("99")).toBeInTheDocument();
  });
});

describe("reports", () => {
  const show = async (kind: LabRun["kind"], report: LabRun["report"]) => {
    open(<LabView startKind={kind} />, { runs: [run({ kind, report })] });
    await screen.findByRole("article");
  };

  it("rehearsal: the wait, the bad rows, the safer steps and the way back", async () => {
    const step = { sql: 'CREATE INDEX "i"', ms: 1200, blocks: [{ table: "orders", what: "writes" as const }] };
    const one = { statements: [step], totalMs: 1300, longestReadMs: 3, longestWriteMs: 1250 };
    const report: RehearsalReport = {
      kind: "rehearsal", tables: [{ name: "orders", rows: 5000, realRows: 5000 }], direct: one,
      safer: { ...one, longestWriteMs: 8, statements: [{ ...step, sql: 'CREATE INDEX CONCURRENTLY "i"', blocks: [] }] },
      advice: ["Add a new column instead"], back: { ...one, warnings: ["orders: Drop x. Going back makes it again, but empty."] },
      badRows: [
        { table: "users", column: "email", rule: "is unique", count: 2, sql: "Q1" }, { table: "users", column: "city", rule: "is required", count: 0, sql: "Q2" },
        { table: "users", column: "bio", rule: "is required", count: null, sql: "Q3" },
      ],
    };
    await show("rehearsal", report);
    expect(screen.getByRole("region", { name: "How long others had to wait" })).toHaveTextContent(/All at once.*1\.3 s.*In safer steps.*8 ms/);
    const bad = screen.getByRole("region", { name: "Rows that would stop it" });
    expect(bad).toHaveTextContent(/2 values come up more than once.*took too long/);
    expect(bad).not.toHaveTextContent("city");
    expect(screen.getByText("Add a new column instead")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "The safer steps" })).toHaveTextContent("CONCURRENTLY");
    expect(screen.getByRole("region", { name: /way back/ })).toHaveTextContent("empty");
  });

  it("queries: times, full reads and what helps", async () => {
    const report: QueriesReport = {
      kind: "queries", timeLimitMs: 10_000, slowTableIds: [], sizes: [{ scale: 1, rows: 10 }, { scale: 100, rows: 1000 }],
      queries: [{ sql: "SELECT 1", points: [{ scale: 1, ms: 0.4 }, { scale: 100, ms: null }], fullScans: ["orders"] }, { sql: "DELETE", points: [], fullScans: [], error: "Only queries that read" }],
      indexes: [{ table: "orders", columns: ["a"], sql: "CREATE INDEX a", sizeBytes: 2048, helps: [{ query: 0, beforeMs: null, afterMs: 0.2 }] }],
    };
    await show("queries", report);
    expect(screen.getByRole("region", { name: "As the data grows" })).toHaveTextContent(/0\.4 ms.*over 10\.0 s.*Reads all of orders.*Only queries that read/);
    expect(screen.getByRole("region", { name: "Indexes that help" })).toHaveTextContent(/Query 1: over 10\.0 s to 0\.2 ms/);
  });

  it("tenants: each table, and rules that close the leaks", async () => {
    const report: TenantsReport = {
      kind: "tenants", fixesWork: true, notes: ["plans has no link"],
      tables: [
        { name: "users", path: "users", leaks: [], ownRowsVisible: true, fix: null },
        { name: "orders", path: "orders → users", leaks: ["read", "add", "delete", "give away"], ownRowsVisible: true, fix: "CREATE POLICY t" },
        { name: "plans", path: null, leaks: [], ownRowsVisible: true, fix: null },
      ],
    };
    await show("tenants", report);
    const list = screen.getByRole("region", { name: "1 table of 2 let one tenant reach another’s rows" });
    expect(list).toHaveTextContent("A tenant can read, add and delete another’s rows, and move its own rows to another.");
    expect(within(list).getAllByRole("img").map((i) => i.getAttribute("aria-label"))).toEqual(["Safe", "Leaks", "Not tested"]);
    expect(screen.getByRole("region", { name: "Rules that close them" })).toHaveTextContent(/nothing got through.*CREATE POLICY t/);
  });

  it.each([[0.123, "0.12 ms"], [12.7, "13 ms"], [3100, "3.1 s"]])("%f reads as %s", (ms, text) => expect(formatMs(ms)).toBe(text));
});
