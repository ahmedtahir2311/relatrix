import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyDdl, type Proposal, type Schema } from "@relatrix/contracts";
import { schema as empty } from "@/test/fixtures";
import { click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import { ProposalsDrawer } from "./proposals-drawer";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const server = startServer();
beforeEach(() => vi.clearAllMocks());

const SHOP = applyDdl(empty(), "CREATE TABLE users (id UUID PRIMARY KEY, nickname TEXT)").schema;
const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  id: "p1", schemaId: "s", from: "Claude Code", summary: "Add reviews", status: "pending", createdAt: new Date().toISOString(), decidedAt: null, fakeData: [],
  sql: "CREATE TABLE reviews (id SERIAL PRIMARY KEY, user_id UUID REFERENCES users(id)); ALTER TABLE users DROP COLUMN nickname", ...over,
});

function open(waiting: Proposal[], { save = async () => undefined, decide = () => ok(null) }: { save?: (s: Schema) => Promise<unknown>; decide?: () => Response } = {}) {
  let left = waiting;
  const onApply = vi.fn(save);
  const onUndo = vi.fn();
  const { calls, handler } = recordCalls((c) => {
    if (c.method === "GET") return ok([...left] as never);
    const res = decide();
    if (res.ok) left = [];
    return res;
  });
  server.use(handler);
  renderUi(<ProposalsDrawer schema={SHOP} open onClose={vi.fn()} onApply={onApply} onUndo={onUndo} />);
  return { onApply, onUndo, answers: () => calls.filter((c) => c.method === "POST") };
}

describe("ProposalsDrawer", () => {
  it("shows what a proposal does, and adds it after a yes", async () => {
    const { onApply, onUndo, answers } = open([proposal()]);
    expect(await screen.findByText("Add reviews")).toBeInTheDocument();
    expect(screen.getByText("CREATE TABLE reviews")).toBeInTheDocument();
    expect(screen.getByText("ALTER TABLE users DROP COLUMN nickname")).toHaveClass("text-danger-soft");
    expect(onApply).not.toHaveBeenCalled();
    click("Accept: Add reviews");
    expect(await screen.findByText(/Nothing waits for you/)).toBeInTheDocument();
    const saved = onApply.mock.lastCall![0];
    expect(saved.tables.map((t) => t.name)).toEqual(["users", "reviews"]);
    expect(saved.tables[0].columns.map((c) => c.name)).toEqual(["id"]);
    expect(answers()).toMatchObject([{ path: "/proposals/p1/decision", body: { accept: true } }]);
    toast.success.mock.lastCall![1].action.onClick();
    expect(onUndo).toHaveBeenCalled();
  });

  it("refuses without touching the design", async () => {
    const { onApply, answers } = open([proposal()]);
    await screen.findByText("Add reviews");
    click("Refuse: Add reviews");
    await waitFor(() => expect(answers()).toMatchObject([{ body: { accept: false } }]));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("keeps a proposal waiting when the design could not be saved", async () => {
    const { answers, onApply } = open([proposal()], { save: async () => { throw new Error("offline"); } });
    await screen.findByText("Add reviews");
    click("Accept: Add reviews");
    await waitFor(() => expect(onApply).toHaveBeenCalled());
    expect(answers()).toEqual([]);
    expect(screen.getByText("Add reviews")).toBeInTheDocument();
  });

  it("offers only a no for what fits no more, and shows a failed answer", async () => {
    open([proposal({ sql: "ALTER TABLE gone ADD COLUMN a INT" })], { decide: () => fail(409, "CONFLICT", "It already has an answer") });
    expect(await screen.findByText(/nothing in this fits any more/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Accept/ })).toBeNull();
    click("Refuse: Add reviews");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Couldn’t refuse it", { description: "It already has an answer" }));
  });
});
