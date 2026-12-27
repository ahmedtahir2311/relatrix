import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useHistoryStore } from "@/features/schemas/stores/history.store";
import { useSchemaEditorStore } from "@/features/schemas";
import { shop } from "@/test/fixtures";
import { click, pick } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import SchemaEditorPage from "./page";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const nav = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/schemas/s",
  useSearchParams: () => new URLSearchParams(nav.query),
}));

const server = startServer();
beforeEach(() => {
  vi.clearAllMocks();
  nav.query = "";
  act(() => useSchemaEditorStore.getState().clearSelection());
  useHistoryStore.setState({ bySchemaId: {}, applyingFromHistory: false });
});

async function open(reply: (c: RecordedCall) => Response | undefined = () => undefined) {
  const { calls, handler } = recordCalls((c) => reply(c) ?? ok(c.path === "/connections" || c.path.startsWith("/lab/runs") || c.path.endsWith("/proposals") ? [] : { ...shop() }));
  server.use(handler);
  const params = Promise.resolve({ id: "s" });
  await act(async () => { renderUi(<Suspense><SchemaEditorPage params={params} /></Suspense>); });
  return () => calls.filter((c) => c.method !== "GET");
}
const ready = () => screen.findByRole("heading", { name: "shop" });
const key = (init: KeyboardEventInit) => fireEvent.keyDown(document.body, init);
const select = (id: string) => act(() => useSchemaEditorStore.getState().selectTable(id));

describe("schema editor", () => {
  it("opens the schema, or says why it can't", async () => {
    let missing = true;
    await open(() => (missing ? fail(404, "NOT_FOUND", "Schema not found") : undefined));
    expect(await screen.findByText("Couldn’t open this schema")).toBeInTheDocument();
    missing = false;
    click(/again|retry/i);
    expect(await ready()).toBeInTheDocument();
  });

  it("Delete removes the selected table; with nothing selected it does nothing", async () => {
    const writes = await open();
    await ready();
    key({ key: "Delete" });
    select("orders");
    key({ key: "Delete" });
    await waitFor(() => expect(writes()).toMatchObject([{ method: "DELETE", path: "/schemas/s/tables/orders" }]));
    expect(useSchemaEditorStore.getState().selectedTableId).toBeNull();
  });

  it("Export shows the design as code", async () => {
    await open((c) => (c.path.startsWith("/schemas/s/code") ? ok([{ name: "schema.prisma", content: "model Orders {}" }]) : undefined));
    await ready();
    await pick("More tools", /^Export/);
    expect(await screen.findByText("model Orders {}")).toBeInTheDocument();
  });

  it("Ctrl+D copies the selected table", async () => {
    const writes = await open();
    await ready();
    select("users");
    key({ key: "d", ctrlKey: true });
    await waitFor(() => expect(writes()).toMatchObject([{ method: "POST", path: "/schemas/s/tables", body: { name: "users_copy", positionX: 60 } }]));
  });

  it("goes to a table's own number of rows, and to its name", async () => {
    await open();
    await ready();
    click("Show tables");
    click("Regenerate data for orders");
    await waitFor(() => expect(screen.getByLabelText("Rows for orders")).toHaveFocus());
    key({ key: "Escape" });
    await pick("More for table users", "Edit name and colour");
    expect(await screen.findByRole("button", { name: "Hide properties" })).toBeInTheDocument();
    expect(useSchemaEditorStore.getState().selectedTableId).toBe("users");
  });

  it("copies a table from its row, selected or not", async () => {
    const writes = await open();
    await ready();
    click("Show tables");
    click("Duplicate orders");
    await waitFor(() => expect(writes()).toMatchObject([{ method: "POST", path: "/schemas/s/tables", body: { name: "orders_copy" } }]));
  });

  it("Ctrl+D copies the table's columns too", async () => {
    const writes = await open();
    await ready();
    select("users");
    key({ key: "d", ctrlKey: true });
    await waitFor(() => expect(writes()).toHaveLength(1));
    await waitFor(() => expect(JSON.stringify(writes().map((c) => c.body))).toContain("isPrimaryKey"), { timeout: 200 });
  });

  it("opens one drawer at a time, from the button, the shortcut or the link", async () => {
    nav.query = "panel=generate";
    await open();
    await ready();
    // The drawers' own buttons can share a name with the toolbar's
    const toolbar = (name: string) => within(screen.getByRole("toolbar", { name: "Schema tools" })).getByRole("button", { name });
    const openDrawers = () => ["Generate", "Migrate", "SQL"].filter((name) => toolbar(name).getAttribute("aria-expanded") === "true");
    expect(openDrawers()).toEqual(["Generate"]);
    key({ key: "Escape" });
    expect(openDrawers()).toEqual([]);
    fireEvent.click(toolbar("Migrate"));
    expect(openDrawers()).toEqual(["Migrate"]);
    fireEvent.click(toolbar("SQL"));
    expect(openDrawers()).toEqual(["SQL"]);
    key({ key: "Enter", ctrlKey: true });
    expect(openDrawers()).toEqual(["Generate"]);
  });

  it("offers the same tools from the menu that small screens get", async () => {
    await open((c) => (c.path.endsWith("/versions") ? ok([]) : undefined));
    await ready();
    const tools = within(screen.getByRole("toolbar", { name: "Schema tools" }));
    await pick("More tools", /^Versions/);
    await waitFor(() => expect(tools.getByRole("button", { name: "Versions" })).toHaveAttribute("aria-expanded", "true"));
    await pick("More tools", /^Edit with SQL/);
    await waitFor(() => expect(tools.getByRole("button", { name: "SQL" })).toHaveAttribute("aria-expanded", "true"));
    fireEvent.keyDown(tools.getByRole("button", { name: "More tools" }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: /^Test in the Lab/ })).toHaveAttribute("href", "/lab?schemaId=s");
  });

  it("marks the tables that a query test found slow", async () => {
    const report = { kind: "queries", slowTableIds: ["orders"], sizes: [], queries: [], indexes: [], timeLimitMs: 1 };
    await open((c) => (c.path.startsWith("/lab/runs") ? ok([{ id: "r", kind: "queries", status: "running", report: null }, { id: "q", kind: "queries", status: "completed", report }]) : undefined));
    await ready();
    expect(await screen.findAllByText("slow")).toHaveLength(1);
  });

  it("reports what the API's validator found", async () => {
    let result = { valid: true, issues: [] as object[] };
    await open((c) => (c.path.endsWith("/validate") ? ok({ ...result }) : undefined));
    await ready();
    await pick("More tools", /^Validate/);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("The schema is valid"));
    result = { valid: false, issues: [{ level: "error", code: "MISSING_PK", message: "No primary key" }] };
    await pick("More tools", /^Validate/);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Found 1 error", { description: "No primary key" }));
  });
});
