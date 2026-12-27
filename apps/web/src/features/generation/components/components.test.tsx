import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/api-client";
import { connection, job, shop } from "@/test/fixtures";
import { choose, click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { setGenerationTransport } from "../api/generation-transport";
import { useGenerationStore } from "../stores/generation.store";
import type { GenerationEvent } from "../types";
import { GenerationPanel } from "./generation-panel";
import { GenerationWatcher } from "./generation-watcher";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/" }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => nav.pathname }));

const server = startServer();
beforeEach(() => {
  vi.clearAllMocks();
  nav.pathname = "/";
  useGenerationStore.getState().reset();
  useGenerationStore.setState({ tableRowCounts: {} });
});

describe("GenerationPanel", () => {
  function open(schema = shop(), reply?: (c: RecordedCall) => Response | undefined) {
    const { calls, handler } = recordCalls((c) => {
      const custom = reply?.(c);
      if (custom) return custom;
      if (c.path.startsWith("/connections")) return ok([connection()]);
      if (c.path === "/generation/estimate") return ok({ ...job().estimate! });
      return ok({ ...job({ id: "new" }) });
    });
    server.use(handler);
    const onJobStarted = vi.fn();
    renderUi(<GenerationPanel schema={schema} onJobStarted={onJobStarted} />);
    return { onJobStarted, posts: () => calls.filter((c) => c.method === "POST") };
  }

  it("estimates, asks, then starts and opens the progress page", async () => {
    const { posts, onJobStarted } = open();
    click("Generate");
    const dialog = await screen.findByRole("dialog");
    expect(posts().map((c) => c.path)).toEqual(["/generation/estimate"]);
    expect(dialog).toHaveTextContent(/1\.\s*users.*2\.\s*orders/);
    click("Start generation");
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/generations/progress?schemaId=s&jobId=new"));
    expect(posts()[1]).toMatchObject({
      path: "/generation/start",
      body: { schemaId: "s", exportFormat: "SQL", tableRowCounts: { users: 100, orders: 100 } },
    });
    expect(onJobStarted).toHaveBeenCalled();
  });

  it("refuses more rows than one job can make, and says so", async () => {
    const schema = shop();
    const one = schema.tables[0]!;
    schema.tables = Array.from({ length: 6 }, (_, i) => ({ ...one, id: `t${i}`, name: `t${i}`, displayName: `T${i}` }));
    schema.relationships = [];
    useGenerationStore.setState({ tableRowCounts: Object.fromEntries(schema.tables.map((t) => [t.id, 100_000])) });
    const { posts } = open(schema);
    expect(screen.getByRole("alert")).toHaveTextContent("One job can make 500,000 rows for all tables together");
    click("Generate");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(posts()).toEqual([]);
  });

  it("starts nothing when cancelled", async () => {
    const { posts } = open();
    click("Generate");
    await screen.findByRole("dialog");
    click("Cancel");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts()).toHaveLength(1);
  });

  it("sends the chosen format and advanced settings", async () => {
    const { posts } = open();
    click(/^CSV/);
    click("Advanced");
    type("Reproducibility seed", "7");
    type("Batch size", "500");
    click("Estimate");
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].body).toMatchObject({ exportFormat: "CSV", seed: 7, batchSize: 500 });
  });

  it("sends the database for a SQL file and the language", async () => {
    const { posts } = open();
    await choose(screen.getByRole("combobox"), "MySQL");
    click("Advanced");
    await choose(screen.getAllByRole("combobox")[1], "German");
    click("Estimate");
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ exportFormat: "SQL", dialect: "mysql", locale: "de" }));
  });

  it("refuses a batch size out of range", async () => {
    const { posts } = open();
    click("Advanced");
    type("Batch size", "100001");
    click("Generate");
    expect(await screen.findByText("Batch size must be between 1 and 100,000")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("a direct seed needs a connection", async () => {
    const { posts } = open();
    click(/Direct seed/);
    click("Generate");
    expect(await screen.findByText("Select a connection to seed")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await choose(screen.getByRole("combobox"), /Local/);
    click("Generate");
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ exportFormat: "DIRECT_SEED", connectionId: "c1" }));
  });

  it("makes realistic rows unless told not to", async () => {
    const { posts } = open();
    click("Estimate");
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0].body).toMatchObject({ realistic: true });
    click(/^Plain/);
    click("Estimate");
    await waitFor(() => expect(posts()).toHaveLength(2));
    expect(posts()[1].body).toMatchObject({ realistic: false });
  });

  it("says where the relationships change the row counts", async () => {
    const warning = "Orders: 30 rows instead of 10, because every row of Users needs at least 3.";
    open(shop(), (c) => (c.path === "/generation/estimate" ? ok({ ...job().estimate!, warnings: [warning] }) : undefined));
    click("Generate");
    expect(await screen.findByRole("dialog")).toHaveTextContent(warning);
  });

  it("has nothing to do for an empty schema", () => {
    open(shop({ tables: [], relationships: [] }));
    expect(screen.getByRole("button", { name: "Generate" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Estimate" })).toBeDisabled();
  });

  it("reports a refused estimate and a refused start", async () => {
    let refuse = "/generation/estimate";
    open(shop(), (c) => (c.path === refuse ? fail(400, "X", "Too many rows") : undefined));
    click("Generate");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Estimate failed", { description: "Too many rows" }));
    refuse = "/generation/start";
    click("Generate");
    await screen.findByRole("dialog");
    click("Start generation");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not start generation", { description: "Too many rows" }));
    expect(nav.push).not.toHaveBeenCalled();
  });
});

describe("GenerationWatcher", () => {
  function watch() {
    let emit!: (e: GenerationEvent) => void;
    const unsubscribe = vi.fn();
    const subscribe = vi.fn((_id: string, on: (e: GenerationEvent) => void) => { emit = on; return unsubscribe; });
    setGenerationTransport({ subscribe });
    const view = renderUi(<GenerationWatcher />);
    act(() => useGenerationStore.getState().startJob("j1"));
    const send = (e: object) => act(() => emit({ jobId: "j1", ...e } as GenerationEvent));
    return { ...view, subscribe, unsubscribe, send };
  }

  it("follows the current job, and only that one", () => {
    const { subscribe, unsubscribe, unmount } = watch();
    expect(subscribe).toHaveBeenCalledWith("j1", expect.any(Function));
    act(() => useGenerationStore.getState().startJob("j2"));
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenLastCalledWith("j2", expect.any(Function));
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ type: "job.completed", totalRows: 1, durationMs: 1, at: 1 }, "success", "Generation complete"],
    [{ type: "job.failed", error: { code: "E", message: "m" }, at: 1 }, "error", "Generation failed"],
  ] as const)("announces %j with a link, and refreshes the list", (event, kind, message) => {
    const { send, queryClient } = watch();
    queryClient.setQueryData(queryKeys.generations(), []);
    send(event);
    expect(toast[kind]).toHaveBeenCalledWith(message, expect.anything());
    expect(queryClient.getQueryState(queryKeys.generations())?.isInvalidated).toBe(true);
    toast[kind].mock.calls[0][1].action.onClick();
    expect(nav.push).toHaveBeenCalledWith("/generations/progress?jobId=j1");
  });

  it("stays quiet on the pages that show the outcome", () => {
    nav.pathname = "/generations/progress";
    watch().send({ type: "job.completed", totalRows: 1, durationMs: 1, at: 1 });
    expect(toast.success).not.toHaveBeenCalled();
  });
});
