import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "@/app/(product)/(app)/dashboard/page";
import { useGenerationStore } from "@/features/generation";
import { formatBytes, formatDuration, initialsOf, plural } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { useUiStore } from "@/stores/ui.store";
import { connection, job, session, shop } from "@/test/fixtures";
import { click, pick } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, startServer } from "@/test/server";
import { Header } from "./layout/header";
import { HeaderTools, HeaderToolsProvider } from "./layout/header-tools";
import { SchemaSwitcher } from "./layout/schema-switcher";
import { SidebarContent } from "./layout/sidebar";
import { KeyboardShortcutsDialog } from "./layout/keyboard-shortcuts-dialog";
import { ErrorBoundary } from "./ui/error-boundary";
import { Field } from "./ui/field";
import { InfoTip } from "./ui/info-tip";
import { Input } from "./ui/input";
import { NumberInput } from "./ui/number-input";
import { Pagination } from "./ui/pagination";

const nav = vi.hoisted(() => ({ path: "/dashboard", params: {} as { id?: string }, replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: nav.replace }),
  usePathname: () => nav.path,
  useParams: () => nav.params,
}));

const server = startServer();
beforeEach(() => {
  nav.path = "/dashboard";
  nav.params = {};
  useAuthStore.getState().setSession(session());
  useGenerationStore.getState().reset();
});

describe("formatting", () => {
  it("handles the edges", () => {
    expect([formatBytes(1023), formatBytes(1536), formatBytes(150 * 1024)]).toEqual(["1023 B", "1.5 KB", "150 KB"]);
    expect([initialsOf("ada  byron lovelace"), initialsOf(""), initialsOf(undefined)]).toEqual(["AB", "?", "?"]);
    expect([plural(0, "table"), plural(1, "table"), plural(2, "table")]).toEqual(["0 tables", "1 table", "2 tables"]);
  });

  // The seconds are rounded after the minutes are taken out
  it("never shows 60 seconds", () => {
    expect(formatDuration(119_700)).toBe("2m 0s");
    expect([formatDuration(59_970), formatDuration(3_599_700), formatDuration(5_000)]).toEqual(["1m 0s", "1h 0m", "5.0s"]);
  });
});

describe("NumberInput", () => {
  function setup() {
    const onCommit = vi.fn();
    render(<NumberInput aria-label="n" value={5} min={1} max={10} onCommit={onCommit} />);
    const input = screen.getByLabelText("n");
    return { onCommit, enter: (value: string) => { fireEvent.change(input, { target: { value } }); fireEvent.blur(input); } };
  }

  it.each([["7", 7], ["99", 10], ["-3", 1], ["2.9", 2]])("commits %s as %s", (typed, committed) => {
    const { onCommit, enter } = setup();
    enter(typed);
    expect(onCommit.mock.calls).toEqual([[committed]]);
  });

  it.each(["", "5"])("commits nothing for %j", (typed) => {
    const { onCommit, enter } = setup();
    enter(typed);
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByLabelText("n")).toHaveValue(5);
  });
});

describe("Pagination", () => {
  it("is hidden for one page and stops at both ends", () => {
    const onPageChange = vi.fn();
    const show = (page: number, total: number) => <Pagination page={page} pageSize={10} total={total} onPageChange={onPageChange} />;
    const { container, rerender } = render(show(0, 10));
    expect(container).toBeEmptyDOMElement();
    rerender(show(0, 21));
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    click("Next page");
    expect(onPageChange).toHaveBeenCalledWith(1);
    rerender(show(2, 21));
    expect(screen.getByText("21–21 of 21")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});

describe("ErrorBoundary", () => {
  it("contains a crash and can try again", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let broken = true;
    const Child = () => { if (broken) throw new Error("boom"); return <p>fine</p>; };
    render(<ErrorBoundary><Child /></ErrorBoundary>);
    expect(screen.getByText("boom")).toBeInTheDocument();
    broken = false;
    click(/try again/i);
    expect(screen.getByText("fine")).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe("Header", () => {
  const crumbs = () => screen.getAllByRole("listitem").map((li) => li.textContent);

  it("names the schema in the breadcrumb", async () => {
    server.use(http.get("/api/schemas/s", () => ok({ ...shop() })));
    nav.path = "/schemas/s/generate";
    nav.params = { id: "s" };
    renderUi(<Header />);
    await waitFor(() => expect(crumbs()).toEqual(["Schemas", "shop", "Generate"]));
    expect(screen.getByRole("link", { name: "Schemas" })).toHaveAttribute("href", "/schemas");
    expect(screen.getByRole("link", { name: "shop" })).toHaveAttribute("href", "/schemas/s");
  });

  it("calls the dashboard by its name only", () => {
    renderUi(<Header />);
    expect(crumbs()).toEqual(["Dashboard"]);
  });

  it("links to a running job from every page but its own", () => {
    useGenerationStore.getState().startJob("j1");
    const { unmount } = renderUi(<Header />);
    expect(screen.getByRole("link", { name: /generating/i })).toHaveAttribute("href", "/generations/progress?jobId=j1");
    unmount();
    nav.path = "/generations/progress";
    renderUi(<Header />);
    expect(screen.queryByRole("link", { name: /generating/i })).not.toBeInTheDocument();
  });

  it("shows a page's tools, and drops them with the page", () => {
    const { rerender } = renderUi(<HeaderToolsProvider><Header /><HeaderTools><button>Publish</button></HeaderTools></HeaderToolsProvider>);
    expect(within(screen.getByRole("banner")).getByRole("button", { name: "Publish" })).toBeInTheDocument();
    rerender(<HeaderToolsProvider><Header /></HeaderToolsProvider>);
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();
  });
});

describe("SchemaSwitcher", () => {
  const summary = (name: string) => ({ id: name, name, description: null, version: 1, tableCount: 2, relationshipCount: 1, createdAt: job().createdAt, updatedAt: job().createdAt });
  const serve = (...names: string[]) => server.use(http.get("/api/schemas", () => ok(names.map(summary))));

  it("is the schema's own name in the editor, and marks it in the list", async () => {
    serve("shop", "blog");
    server.use(http.get("/api/schemas/shop", () => ok({ ...shop() })));
    nav.path = "/schemas/shop";
    nav.params = { id: "shop" };
    renderUi(<Header />);
    fireEvent.click(await screen.findByRole("button", { name: "shop. Switch schema" }));
    expect(await screen.findByRole("link", { current: "page", name: /^shop/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^blog/ })).toHaveAttribute("href", "/schemas/blog");
    expect(screen.getByRole("link", { name: "All schemas" })).toHaveAttribute("href", "/schemas");
    // Two are found faster by eye
    expect(screen.queryByLabelText("Find a schema")).not.toBeInTheDocument();
  });

  it("searches when there are many", async () => {
    serve("a1", "a2", "a3", "a4", "a5", "a6", "a7", "Shop");
    renderUi(<SchemaSwitcher name="other" />);
    fireEvent.click(screen.getByRole("button", { name: "other. Switch schema" }));
    fireEvent.change(await screen.findByLabelText("Find a schema"), { target: { value: "sho" } });
    expect(screen.getByRole("link", { name: /^Shop/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^a1/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Find a schema"), { target: { value: "zzz" } });
    expect(screen.getByText("No schema has that in its name.")).toBeInTheDocument();
  });

  it("starts a new schema, which stays open when the list closes", async () => {
    serve();
    renderUi(<SchemaSwitcher name="other" />);
    fireEvent.click(screen.getByRole("button", { name: "other. Switch schema" }));
    fireEvent.click(await screen.findByRole("button", { name: "New schema" }));
    expect(await screen.findByRole("dialog", { name: "New schema" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "All schemas" })).not.toBeInTheDocument();
  });
});

describe("InfoTip", () => {
  const tip = () => screen.getByRole("button", { name: "What is this? Primary key" });
  const note = () => screen.queryByRole("note");

  it("shows while pointed at, and a click keeps it", () => {
    renderUi(<InfoTip term="primaryKey" />);
    expect(note()).not.toBeInTheDocument();
    fireEvent.pointerEnter(tip(), { pointerType: "mouse" });
    expect(note()).toHaveTextContent("tells every row apart");
    expect(tip()).toHaveAccessibleDescription(/tells every row apart/);
    fireEvent.pointerLeave(tip(), { pointerType: "mouse" });
    expect(note()).not.toBeInTheDocument();
    fireEvent.pointerEnter(tip(), { pointerType: "mouse" });
    fireEvent.click(tip());
    fireEvent.pointerLeave(tip(), { pointerType: "mouse" });
    expect(note()).toBeInTheDocument();
    fireEvent.click(tip());
    expect(note()).not.toBeInTheDocument();
  });

  it("opens with a tap or a key, and closes with Escape", () => {
    renderUi(<InfoTip term="primaryKey" />);
    fireEvent.click(tip());
    expect(note()).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(note()).not.toBeInTheDocument();
  });

  it("leaves the focus where it was", () => {
    renderUi(<><Input aria-label="other" /><InfoTip term="primaryKey" /></>);
    screen.getByLabelText("other").focus();
    fireEvent.pointerEnter(tip(), { pointerType: "mouse" });
    fireEvent.pointerLeave(tip(), { pointerType: "mouse" });
    expect(screen.getByLabelText("other")).toHaveFocus();
  });

  it("does not change the name of the field it explains", () => {
    renderUi(<Field label="Host" info="host"><Input /></Field>);
    expect(screen.getByRole("textbox")).toHaveAccessibleName("Host");
  });
});

describe("Sidebar", () => {
  const summary = (id: string, name: string) => ({ id, name, description: null, version: 1, tableCount: 2, relationshipCount: 1, createdAt: job().createdAt, updatedAt: job().createdAt });
  const serve = (...names: string[]) => server.use(http.get("/api/schemas", () => ok(names.map((n) => summary(n, n)))));

  it("names every page with what it is for, marks the open one, and lists no single schema", () => {
    serve("shop");
    nav.path = "/schemas/s";
    renderUi(<SidebarContent />);
    const links = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/dashboard", "/schemas", "/generations", "/lab", "/connections", "/sql", "/integrations"]);
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(["Design and test", "Databases"]);
    expect(within(screen.getByRole("list", { name: "Design and test" })).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/schemas", "/generations", "/lab"]);
    expect(screen.getByRole("link", { current: "page" })).toHaveTextContent("SchemasPlan your tables");
    expect(screen.queryByText("shop")).not.toBeInTheDocument();
  });

  it("keeps every page reachable by name when it shows icons only", () => {
    nav.path = "/lab";
    renderUi(<SidebarContent compact />);
    for (const name of ["Dashboard", "Schemas", "Generations", "Connections", "SQL editor", "Integrations"]) expect(screen.getByRole("link", { name })).toBeInTheDocument();
    expect(screen.getByRole("link", { current: "page" })).toHaveAccessibleName("Lab");
    expect(screen.getByRole("button", { name: /^Expand sidebar/ })).toBeInTheDocument();
  });

  it("opens the shortcuts and signs out from the account menu", async () => {
    serve();
    server.use(http.post("/api/auth/sign-out", () => ok({ ok: true })));
    useUiStore.getState().setShortcutsDialog(false);
    renderUi(<SidebarContent />);
    await pick("Account menu for Ada", "Keyboard shortcuts");
    expect(useUiStore.getState().shortcutsDialogOpen).toBe(true);
    await pick("Account menu for Ada", "Sign out");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sign-in"));
    expect(useAuthStore.getState().user).toBeNull();
  });
});

describe("KeyboardShortcutsDialog", () => {
  it("opens with ?, but not while typing", async () => {
    useUiStore.getState().setShortcutsDialog(false);
    renderUi(<><input aria-label="field" /><KeyboardShortcutsDialog /></>);
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "?" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "?" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Keyboard shortcuts");
  });
});

describe("dashboard", () => {
  const summary = { id: "s", name: "shop", description: null, version: 1, tableCount: 2, relationshipCount: 1, createdAt: job().createdAt, updatedAt: job().createdAt };
  const serve = (jobs: object[], broken = false) =>
    server.use(
      http.get("/api/schemas", () => ok([summary])),
      http.get("/api/connections", () => ok([connection(), connection({ id: "c2", status: "failed" })])),
      http.get("/api/generation/jobs", () => (broken ? fail(500, "X", "down") : ok(jobs as never))),
    );

  it("sums up the workspace", async () => {
    serve([{ ...job({ status: "completed", rowsGenerated: 1500 }) }, { ...job({ id: "j2", status: "failed" }) }]);
    renderUi(<DashboardPage />);
    expect(await screen.findByText("1 of 2")).toBeInTheDocument();
    expect(screen.getByText("2 tables, 1 relationship")).toBeInTheDocument();
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Ada");
  });

  it("helps a new user start", async () => {
    serve([]);
    renderUi(<DashboardPage />);
    expect(await screen.findByText("No finished jobs yet")).toBeInTheDocument();
    expect(screen.queryByText("Recent jobs")).not.toBeInTheDocument();
  });

  it("shows an error when one part fails", async () => {
    serve([], true);
    renderUi(<DashboardPage />);
    expect(await screen.findByText("Couldn’t load your dashboard")).toBeInTheDocument();
  });
});
