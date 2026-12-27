import { useState } from "react";
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { designFromDraft, type AiProvider, type DraftColumn, type Schema, type SchemaDraft, type Suggestion } from "@relatrix/contracts";
import { column, shop, table } from "@/test/fixtures";
import { click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { DescribeDatabase } from "./describe-database";
import { SuggestDrawer } from "./suggest-drawer";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const copyText = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/copy-text", () => ({ copyText }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const col = (name: string, extra: Partial<DraftColumn> = {}): DraftColumn => ({
  name, dataType: "VARCHAR", isPrimaryKey: false, isRequired: true, isUnique: false, defaultValue: null, values: null, provider: null, references: null, ...extra,
});
const id = col("id", { dataType: "SERIAL", isPrimaryKey: true });
const DRAFT: SchemaDraft = {
  provider: "anthropic", name: "gym", description: "A gym.",
  ...designFromDraft([
    { name: "members", columns: [id, col("full_name")] },
    { name: "bookings", columns: [id, col("member_id", { references: { table: "members", column: "id", minChildren: 0, maxChildren: 3, onDelete: "CASCADE" } })] },
  ]),
  notes: ["Something was left out."],
};

function answer(reply: (c: RecordedCall) => Response, provider: AiProvider | null = "anthropic") {
  const integrations = { ai: provider && { provider, keyEnd: "WXYZ", savedAt: "2026-12-01T00:00:00Z" }, sandbox: null, server: { sandbox: false, email: false, errorTracking: false } };
  const { calls, handler } = recordCalls((c) => (c.path === "/integrations" ? ok(integrations as never) : reply(c)));
  server.use(handler);
  return () => calls.filter((c) => c.method === "POST");
}

describe("DescribeDatabase", () => {
  const seen = vi.fn();
  function Form() {
    const [draft, setDraft] = useState<SchemaDraft | null>(null);
    return <DescribeDatabase draft={draft} onDraft={(d) => { seen(d); setDraft(d); }} />;
  }
  const LABEL = "What should it keep track of?";

  it("asks for a key first, and says where to get one connected", async () => {
    answer(() => ok(null), null);
    renderUi(<Form />);
    expect(await screen.findByRole("link", { name: "Connect an AI service" })).toHaveAttribute("href", "/integrations");
    expect(screen.queryByLabelText(LABEL)).toBeNull();
  });

  it("drafts, says who gets the words, and lets a table be left out", async () => {
    const posts = answer(() => ok(DRAFT as never));
    renderUi(<Form />);
    await screen.findByLabelText(LABEL);
    expect(screen.getByText(/Anthropic gets it with your key and bills you/)).toBeInTheDocument();
    type(LABEL, "A gym with members");
    click("Draft the tables");
    const preview = await screen.findByRole("region", { name: "Draft" });
    expect(posts()).toMatchObject([{ path: "/assistant/draft", body: { description: "A gym with members" } }]);
    expect(within(preview).getByText("2 tables")).toBeInTheDocument();
    expect(within(preview).getByLabelText("Points at members")).toBeInTheDocument();
    expect(within(preview).getByText("Something was left out.")).toBeInTheDocument();

    click("Leave out members");
    const { design } = seen.mock.lastCall![0] as SchemaDraft;
    expect(design.tables.map((t) => t.name)).toEqual(["bookings"]);
    expect(design.relationships).toEqual([]);
    expect(design.tables[0].columns[1]).toMatchObject({ name: "member_id", isForeignKey: false });
    expect(screen.getByRole("button", { name: "Leave out bookings" })).toBeDisabled();
  });

  it("sends nothing for a word or two, and shows why a draft failed", async () => {
    const posts = answer(() => fail(429, "TOO_MANY_REQUESTS", "Your account has reached its limit"));
    renderUi(<Form />);
    await screen.findByLabelText(LABEL);
    type(LABEL, "a shop");
    click("Draft the tables");
    expect(await screen.findByText(/Say a little more/)).toBeInTheDocument();
    expect(posts()).toEqual([]);
    type(LABEL, "a shop for bicycles");
    click("Draft the tables");
    expect(await screen.findByText("Your account has reached its limit")).toBeInTheDocument();
    expect(screen.getByLabelText(LABEL)).toHaveValue("a shop for bicycles");
  });
});

describe("SuggestDrawer", () => {
  const SUGGESTIONS: Suggestion[] = [
    { id: "1", title: "Add a table: refunds", reason: "Money goes back too.", change: { kind: "table", table: { name: "refunds", columns: [id] } } },
    { id: "2", title: "Add email to users", reason: "To reach them.", change: { kind: "column", table: "users", column: col("email") } },
    { id: "3", title: "Index orders by user_id", reason: "Slow without.", change: { kind: "index", table: "orders", columns: ["user_id"], sql: "CREATE INDEX x;" } },
  ];
  const saved = vi.fn<(s: Schema) => Promise<void>>(async () => undefined);
  function Editor({ start = shop() }: { start?: Schema }) {
    const [schema, setSchema] = useState(start);
    return <SuggestDrawer schema={schema} open onClose={() => undefined} onApply={async (s) => { await saved(s); setSchema(s); }} />;
  }
  const look = async (suggestions = SUGGESTIONS) => {
    const posts = answer(() => ok({ provider: "openai", suggestions } as never), "openai");
    renderUi(<Editor />);
    await screen.findByRole("button", { name: "Look for improvements" });
    click("Look for improvements");
    await waitFor(() => expect(screen.getByRole("button", { name: "Look again" })).toBeEnabled());
    return posts;
  };

  it("asks for nothing while it is closed", async () => {
    const { calls, handler } = recordCalls();
    server.use(handler);
    renderUi(<SuggestDrawer schema={shop()} open={false} onClose={() => undefined} onApply={saved} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([]);
  });

  it("adds one, and only that one", async () => {
    const posts = await look();
    expect(posts()).toMatchObject([{ path: "/assistant/suggest", body: { schemaId: "s" } }]);
    expect(saved).not.toHaveBeenCalled();
    click("Add: Add email to users");
    expect(await screen.findByText("Added")).toBeInTheDocument();
    const next = saved.mock.lastCall![0];
    expect(next.tables).toHaveLength(2);
    expect(next.tables[0].columns.map((c) => c.name)).toEqual(["id", "email"]);
  });

  it("adds the rest in one save", async () => {
    await look();
    click("Add all 2");
    await waitFor(() => expect(screen.getAllByText("Added")).toHaveLength(2));
    expect(saved).toHaveBeenCalledTimes(1);
    expect(saved.mock.lastCall![0].tables.map((t) => t.name)).toEqual(["users", "orders", "refunds"]);
  });

  it("gives an index as SQL to copy, since a design can't hold one", async () => {
    await look();
    click("Copy SQL: Index orders by user_id");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("SQL copied"));
    expect(copyText).toHaveBeenCalledWith("CREATE INDEX x;");
    expect(screen.queryByRole("button", { name: "Add: Index orders by user_id" })).toBeNull();
  });

  it("says so when one no longer fits, and offers it again when a save fails", async () => {
    await look([{ id: "1", title: "Connect a.b", reason: "", change: { kind: "unique", table: "gone", column: "b" } }, SUGGESTIONS[0]]);
    click("Add: Connect a.b");
    expect(toast.info).toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
    saved.mockRejectedValueOnce(new Error("no"));
    click("Add: Add a table: refunds");
    await waitFor(() => expect(saved).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Add: Add a table: refunds" })).toBeEnabled());
  });

  it("says when there is nothing to add", async () => {
    await look([]);
    expect(screen.getByText(/The design looks complete/)).toBeInTheDocument();
  });

  it("shows why it failed, and waits for a first table", async () => {
    answer(() => fail(502, "BAD_GATEWAY", "OpenAI could not be reached"), "openai");
    const { unmount } = renderUi(<Editor start={shop({ tables: [table("t", [column("t.id")])], relationships: [] })} />);
    await screen.findByRole("button", { name: "Look for improvements" });
    click("Look for improvements");
    expect(await screen.findByRole("alert")).toHaveTextContent("OpenAI could not be reached");
    unmount();
    renderUi(<Editor start={shop({ tables: [], relationships: [] })} />);
    expect(await screen.findByRole("button", { name: "Look for improvements" })).toBeDisabled();
  });
});
