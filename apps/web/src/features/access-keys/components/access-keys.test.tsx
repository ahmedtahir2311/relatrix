import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccessKey } from "@relatrix/contracts";
import { connection, shop } from "@/test/fixtures";
import { click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import { AccessKeysSection } from "./access-keys-section";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));
vi.mock("@/lib/copy-text", () => ({ copyText }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const SCHEMA = "3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f";
const CONNECTION = "4f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f";
const KEY = "rlx_secret-WXYZ";
const now = new Date().toISOString();
const made: AccessKey = { id: "k1", name: "Claude", keyEnd: "WXYZ", status: "active", schemas: [{ id: SCHEMA, name: "shop" }], canPropose: true, canGenerate: false, connections: [], createdAt: now, expiresAt: now, lastUsedAt: null };

function open(start: AccessKey[] = [], refuse?: string) {
  let keys = start;
  const { calls, handler } = recordCalls((c) => {
    if (c.path.startsWith("/schemas")) return ok([{ ...shop(), id: SCHEMA }] as never);
    if (c.path.startsWith("/connections")) return ok([connection({ id: CONNECTION, name: "Test DB" })] as never);
    if (c.path.startsWith("/access-keys/log")) return ok([{ id: "1", keyName: "Claude", tool: "get_schema", detail: "You can’t use that schema.", ok: false, createdAt: now }], { total: 1, offset: 0, limit: 20 });
    if (c.method === "POST") {
      if (refuse) return fail(400, "BAD_REQUEST", refuse);
      keys = [made];
      return ok({ ...made, key: KEY } as never);
    }
    if (c.method === "DELETE") keys = [];
    return ok([...keys] as never);
  });
  server.use(handler);
  renderUi(<AccessKeysSection />);
  return { writes: () => calls.filter((c) => c.method !== "GET"), calls };
}

describe("AccessKeysSection", () => {
  it("makes a key that only reads what was chosen, and shows it once", async () => {
    const { writes } = open();
    await screen.findByText("No assistant can use your account.");
    click("New key");
    click("Make the key");
    expect(await screen.findByText(/Give it a name/)).toBeInTheDocument();
    type("Name", "Claude");
    click("Make the key");
    expect(await screen.findByText("Choose at least one schema")).toBeInTheDocument();
    expect(writes()).toEqual([]);

    fireEvent.click(await screen.findByRole("checkbox", { name: "shop" }));
    click("Make the key");
    const command = await screen.findByRole("region", { name: "Claude Code" });
    expect(command).toHaveTextContent(`claude mcp add --transport http relatrix ${window.location.origin}/api/mcp --header "Authorization: Bearer ${KEY}"`);
    expect(writes()).toMatchObject([{ path: "/access-keys", body: { name: "Claude", schemaIds: [SCHEMA], canPropose: false, canGenerate: false, connectionIds: [], expiresInDays: 90 } }]);
    click("Copy for Cursor");
    expect(JSON.parse(copyText.mock.lastCall![0]).mcpServers.relatrix.headers.Authorization).toBe(`Bearer ${KEY}`);

    click("Done");
    expect(await screen.findByRole("heading", { name: "Claude" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(KEY);
  });

  it("offers databases only to a key that generates", async () => {
    const { writes } = open([], "You have 20 keys.");
    click("New key");
    type("Name", "Cursor");
    fireEvent.click(screen.getByRole("switch", { name: /All schemas/ }));
    expect(screen.queryByRole("checkbox", { name: "Test DB" })).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: /Generate data/ }));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Test DB" }));
    click("Make the key");
    expect(await screen.findByText("You have 20 keys.")).toBeInTheDocument();
    expect(writes()).toMatchObject([{ body: { schemaIds: null, canGenerate: true, connectionIds: [CONNECTION] } }]);
  });

  it("says what a key may do, and deletes it after a yes", async () => {
    const { writes } = open([made, { ...made, id: "k2", name: "Old", status: "ended" }]);
    const row = (await screen.findByRole("heading", { name: "Claude" })).closest("li")!;
    expect(row).toHaveTextContent("Reads, proposes changes");
    expect(row).toHaveTextContent("Never used");
    expect(screen.getByRole("heading", { name: "Old" }).closest("li")).toHaveTextContent("Stopped working when your password changed");
    click("Delete Claude");
    expect(writes()).toEqual([]);
    click("Delete key");
    await waitFor(() => expect(writes()).toMatchObject([{ method: "DELETE", path: "/access-keys/k1" }]));
  });

  it("loads the log when it is opened", async () => {
    const { calls } = open();
    await screen.findByText("No assistant can use your account.");
    expect(calls.some((c) => c.path.includes("/log"))).toBe(false);
    const details = screen.getByText("What assistants did").closest("details")!;
    details.open = true;
    fireEvent(details, new Event("toggle"));
    expect(await within(details).findByText("Read a schema")).toBeInTheDocument();
    expect(within(details).getByLabelText("Refused")).toBeInTheDocument();
  });
});
