import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connection } from "@/test/fixtures";
import { click, pick, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { ConnectionDetailsDialog } from "./connection-details-dialog";
import { ConnectionForm } from "./connection-form";
import { ConnectionList } from "./connection-list";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));

const server = startServer();
function api(reply: (call: RecordedCall) => Response) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  return calls;
}
const saved = connection();
const healthy = { ok: true, latencyMs: 12, serverVersion: "PostgreSQL 17" };

beforeEach(() => vi.clearAllMocks());

describe("ConnectionForm", () => {
  function open(edit?: typeof saved) {
    const onOpenChange = vi.fn();
    renderUi(<ConnectionForm open edit={edit} onOpenChange={onOpenChange} trigger={null} />);
    return onOpenChange;
  }
  function fill() {
    type("Name", "Local");
    type("Host", "db.test");
    type("Port", "5433");
    type("Database", "shop");
    type("Username", "app");
    type("Password", "secret");
  }

  it("saves a new connection and closes", async () => {
    const calls = api(() => ok({ ...saved }));
    const onOpenChange = open();
    fill();
    fireEvent.click(screen.getByRole("switch", { name: /Require SSL/ }));
    fireEvent.click(screen.getByRole("switch", { name: /self-signed/ }));
    click("Save connection");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(calls).toMatchObject([{
      method: "POST", path: "/connections",
      body: { name: "Local", host: "db.test", port: 5433, database: "shop", username: "app", password: "secret", ssl: true, sslAllowSelfSigned: true, dialect: "postgresql" },
    }]);
  });

  it("offers self-signed certificates only with SSL, and off to start with", () => {
    open();
    expect(screen.queryByRole("switch", { name: /self-signed/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: /Require SSL/ }));
    expect(screen.getByRole("switch", { name: /self-signed/ })).not.toBeChecked();
  });

  it("asks for what is missing, and clears an error as its field changes", async () => {
    open();
    click("Save connection");
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThanOrEqual(3));
    const before = screen.getAllByRole("alert").length;
    type("Name", "Local");
    expect(screen.getAllByRole("alert")).toHaveLength(before - 1);
  });

  it("tests what is typed, without saving it", async () => {
    const calls = api(() => ok(healthy));
    open();
    fill();
    click("Test connection");
    expect(await screen.findByText(/12 ms/)).toBeInTheDocument();
    expect(calls.map((c) => c.path)).toEqual(["/connections/probe"]);
    type("Host", "other");
    expect(screen.queryByText(/12 ms/)).not.toBeInTheDocument();
  });

  it.each([[true, 1], [false, 0]])("repeats a test on what it saved only if it passed: %s", async (passed, tests) => {
    const calls = api((c) => (c.path === "/connections" ? ok({ ...connection({ id: "new" }) }) : ok({ ...healthy, ok: passed })));
    const onOpenChange = open();
    fill();
    click("Test connection");
    await screen.findByText(passed ? /12 ms/ : "Couldn’t connect");
    click("Save connection");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    await waitFor(() => expect(calls.filter((c) => c.path === "/connections/new/test")).toHaveLength(tests));
  });

  it("shows why a test failed", async () => {
    api(() => ok({ ok: false, latencyMs: 1, error: "timeout expired" }));
    open();
    fill();
    click("Test connection");
    expect(await screen.findByText("timeout expired")).toBeInTheDocument();
  });

  it("shows the API's refusal and stays open", async () => {
    api(() => fail(409, "CONFLICT", "Too many of these"));
    const onOpenChange = open();
    fill();
    click("Save connection");
    expect(await screen.findByText("Too many of these")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("fills the form from a URL", async () => {
    open();
    click("Import from URL");
    type("Connection string", "redis://x");
    click("Fill in the form");
    expect(await screen.findByRole("alert")).toHaveTextContent(/isn’t supported/);
    type("Connection string", "postgresql://ada:p%40ss@pg.test:6000/shop?sslmode=require");
    click("Fill in the form");
    expect(screen.getByLabelText("Host")).toHaveValue("pg.test");
    expect(screen.getByLabelText("Port")).toHaveValue("6000");
    expect(screen.getByLabelText("Password")).toHaveValue("p@ss");
    expect(screen.getByRole("switch", { name: /Require SSL/ })).toBeChecked();
    expect(screen.getByRole("switch", { name: /self-signed/ })).toBeChecked();
  });

  it("saves a MySQL connection, on its usual port", async () => {
    const calls = api(() => ok({ ...saved, dialect: "mysql" }));
    open();
    click("MySQL");
    expect(screen.getByLabelText("Port")).toHaveValue("3306");
    fill();
    click("Save connection");
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "POST", path: "/connections", body: { dialect: "mysql" } }));
  });

  it.each([
    ["The host name could not be found", "Host"],
    ["The database name is taken", "Database"],
    ["That name is taken", "Name"],
  ])("puts “%s” under %s", async (message, label) => {
    api(() => fail(400, "BAD_REQUEST", message));
    open();
    fill();
    click("Save connection");
    await screen.findByText(message);
    expect(screen.getByLabelText(label)).toBeInvalid();
  });

  describe("editing", () => {
    it("keeps the saved password when none is typed", async () => {
      const calls = api(() => ok({ ...saved }));
      const onOpenChange = open(saved);
      type("Name", "Renamed");
      click("Save connection");
      await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
      expect(calls[0]).toMatchObject({ method: "PATCH", path: "/connections/c1", body: { name: "Renamed" } });
      expect(calls[0].body).not.toHaveProperty("password");
    });

    it("tests the saved connection, but wants the password for a changed one", async () => {
      const calls = api(() => ok(healthy));
      open(saved);
      click("Test connection");
      expect(await screen.findByText(/12 ms/)).toBeInTheDocument();
      type("Host", "other");
      click("Test connection");
      expect(await screen.findByText("Enter the password to test your changes.")).toBeInTheDocument();
      expect(calls.map((c) => c.path)).toEqual(["/connections/c1/test"]);
    });
  });

  // "username" and "hostname" contain "name", which is looked for first
  it("puts an API error about the username under Username", async () => {
    api(() => fail(400, "BAD_REQUEST", "The username is not allowed"));
    open();
    fill();
    click("Save connection");
    await screen.findByText("The username is not allowed");
    expect(screen.getByLabelText("Username")).toBeInvalid();
  });
});

describe("ConnectionList", () => {
  const rows = Array.from({ length: 12 }, (_, i) => connection({ id: `c${i}`, name: `db-${i}`, host: `h${i}.test` }));

  it("offers to add one when there are none", async () => {
    api(() => ok([]));
    renderUi(<ConnectionList />);
    expect(await screen.findByText("No connections yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New connection" })).toBeInTheDocument();
  });

  it("can try again after an error", async () => {
    let broken = true;
    api(() => (broken ? fail(500, "X", "down") : ok([saved])));
    renderUi(<ConnectionList />);
    expect(await screen.findByText("Couldn’t load your connections")).toBeInTheDocument();
    broken = false;
    click(/again|retry/i);
    expect(await screen.findByRole("button", { name: "Local" })).toBeInTheDocument();
  });

  it("pages, and searches every page", async () => {
    api(() => ok(rows));
    renderUi(<ConnectionList />);
    await screen.findByRole("button", { name: "db-0" });
    expect(screen.getAllByRole("row")).toHaveLength(11);
    click(/next/i);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    type("Search connections", "H3.TEST");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    type("Search connections", "zzz");
    expect(screen.getByText("No connections match “zzz”")).toBeInTheDocument();
    click("Clear search");
    expect(screen.getAllByRole("row")).toHaveLength(11);
  });

  it("deletes only after confirmation", async () => {
    let list = [saved];
    const calls = api((c) => {
      if (c.method === "DELETE") list = [];
      return ok(list);
    });
    renderUi(<ConnectionList />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete Local" }));
    await screen.findByRole("alertdialog");
    click("Cancel");
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Delete Local" }));
    await screen.findByRole("alertdialog");
    click("Delete connection");
    expect(await screen.findByText("No connections yet")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "DELETE")?.path).toBe("/connections/c1");
  });

  it("says so when a delete fails, and keeps the row", async () => {
    api((c) => (c.method === "DELETE" ? fail(500, "X", "down") : ok([saved])));
    renderUi(<ConnectionList />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete Local" }));
    await screen.findByRole("alertdialog");
    click("Delete connection");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t delete Local", { description: "down" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("shows three actions on each row, and the rest in a menu", async () => {
    const calls = api((c) => (c.path.endsWith("/test") ? ok(healthy) : ok([saved])));
    renderUi(<ConnectionList />);
    fireEvent.click(await screen.findByRole("button", { name: "Open Local in the SQL editor" }));
    expect(nav.push).toHaveBeenCalledWith("/sql?connectionId=c1");
    await pick("More for Local", "Test connection");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Connected to Local in 12 ms"));
    expect(calls.some((c) => c.path === "/connections/c1/test")).toBe(true);
    click("Edit Local");
    expect(await screen.findByText("Edit connection")).toBeInTheDocument();
  });

  it("opens the details, and the form from there", async () => {
    api(() => ok([saved]));
    renderUi(<ConnectionList />);
    fireEvent.click(await screen.findByRole("button", { name: "Local" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Edit" }));
    expect(await screen.findByText("Edit connection")).toBeInTheDocument();
    expect(screen.getByLabelText("Host")).toHaveValue("db.test");
  });
});

describe("ConnectionDetailsDialog", () => {
  afterEach(() => vi.useRealTimers());
  const show = (c = saved) => renderUi(<ConnectionDetailsDialog connection={c} onClose={vi.fn()} onEdit={vi.fn()} />);
  const string = () => screen.getByText(/^postgresql:\/\//).textContent;

  it("shows the password only on request, and hides it again after 20 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = api(() => ok({ password: "s3cret" }));
    show();
    expect(string()).toBe("postgresql://app:••••••@db.test:5432/shop");
    expect(calls).toHaveLength(0);
    click("Reveal password");
    await waitFor(() => expect(string()).toContain("s3cret"));
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(string()).not.toContain("s3cret");
  });

  it("copies the string with the password without showing it", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    api(() => ok({ password: "s3cret" }));
    show();
    click("Copy with password");
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("postgresql://app:s3cret@db.test:5432/shop"));
    expect(string()).not.toContain("s3cret");
    vi.unstubAllGlobals();
  });

  it("reports a refused reveal", async () => {
    api(() => fail(429, "TOO_MANY_REQUESTS", "Slow down"));
    show();
    click("Reveal password");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t reveal the password", { description: "Slow down" }));
  });

  it("shows the last error until a new test replaces it", async () => {
    api(() => ok(healthy));
    show(connection({ status: "failed", lastError: "refused" }));
    expect(screen.getByText(/Last error: refused/)).toBeInTheDocument();
    click("Test connection");
    expect(await screen.findByText(/12 ms/)).toBeInTheDocument();
    expect(screen.queryByText(/Last error/)).not.toBeInTheDocument();
  });
});
