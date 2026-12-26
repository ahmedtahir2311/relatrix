import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SchemaComparison } from "@relatrix/contracts";
import { connection, shop } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { MigrationPanel } from "./migration-panel";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const comparison = (overrides: Partial<SchemaComparison> = {}): SchemaComparison => ({
  dialect: "postgresql", notes: [], fullSql: "ALTER TABLE users ADD age;", fingerprint: "f1",
  changes: [{ table: "users", column: "age", summary: "Add age (INTEGER)", risk: "safe" }],
  ...overrides,
});
const drop = { table: "users", column: "email", summary: "Drop email", risk: "loses_data" as const, warning: "Deletes the values" };

async function open(found: SchemaComparison = comparison(), reply?: (c: RecordedCall) => Response | undefined) {
  const { calls, handler } = recordCalls((c) => {
    const custom = reply?.(c);
    if (custom) return custom;
    if (c.path.startsWith("/connections")) return ok([connection()]);
    if (c.path === "/migration/compare") return ok({ ...found });
    return ok({ id: "m1", tablesApplied: 1, exportInfo: null });
  });
  server.use(handler);
  const { rerender } = renderUi(<MigrationPanel schema={shop()} />);
  click(/^Update Changes/);
  return { rerender, posts: () => calls.filter((c) => c.method === "POST") };
}
async function compare() {
  await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Select a saved connection"));
  await choose(screen.getByRole("combobox"), /Local/);
  click("Compare");
  await screen.findByRole("button", { name: "Compare again" });
}

describe("UpdatePanel", () => {
  it("shows what would change before it changes anything, then sends what was reviewed", async () => {
    const { posts } = await open(comparison({ notes: ["Left alone: legacy."] }));
    await compare();
    expect(screen.getByRole("status")).toHaveTextContent("1 change to make");
    const table = screen.getByRole("region", { name: "Changes to users" });
    expect(within(table).getByRole("img", { name: "Safe" })).toBeInTheDocument();
    expect(screen.getByText("Left alone: legacy.")).toBeInTheDocument();
    expect(screen.getByText("ALTER TABLE users ADD age;")).toBeInTheDocument();
    expect(posts()).toMatchObject([{ path: "/migration/compare", body: { schemaId: "s", connectionId: "c1" } }]);

    click("Update database");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Database updated", { description: "1 table changed" }));
    expect(posts()[1]).toMatchObject({ path: "/migration/update", body: { schemaId: "s", connectionId: "c1", fingerprint: "f1", allowDataLoss: false } });
    expect(screen.queryByRole("button", { name: "Update database" })).not.toBeInTheDocument();
  });

  it("asks for a connection first", async () => {
    const { posts } = await open();
    click("Compare");
    expect(await screen.findByText("Select a connection to compare with")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("deletes data only after a separate yes", async () => {
    const { posts } = await open(comparison({ changes: [drop] }));
    await compare();
    expect(screen.getByRole("img", { name: "Deletes data" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update database" })).toBeDisabled();
    screen.getByRole("switch", { name: /Delete the data/ }).click();
    await waitFor(() => expect(screen.getByRole("button", { name: "Update database" })).toBeEnabled());
    click("Update database");
    await waitFor(() => expect(posts()[1]?.body).toMatchObject({ allowDataLoss: true }));
  });

  it("forgets the yes when compared again", async () => {
    await open(comparison({ changes: [drop] }));
    await compare();
    screen.getByRole("switch").click();
    await waitFor(() => expect(screen.getByRole("switch")).toBeChecked());
    click("Compare again");
    await waitFor(() => expect(screen.queryByRole("switch")).not.toBeInTheDocument());
    expect(await screen.findByRole("switch")).not.toBeChecked();
  });

  it("offers nothing when they match", async () => {
    await open(comparison({ changes: [], fullSql: "" }));
    await compare();
    expect(screen.getByRole("status")).toHaveTextContent("The database matches the design.");
    expect(screen.queryByRole("button", { name: "Update database" })).not.toBeInTheDocument();
  });

  it("is out of date once the design changes", async () => {
    const { rerender } = await open();
    await compare();
    rerender(<MigrationPanel schema={shop({ version: 2 })} />);
    expect(screen.getByRole("status")).toHaveTextContent("Compare again");
    expect(screen.queryByRole("button", { name: "Update database" })).not.toBeInTheDocument();
  });

  it.each(["/migration/compare", "/migration/update"])("says why %s was refused, and stays", async (path) => {
    await open(comparison(), (c) => (c.path === path ? fail(400, "BAD_REQUEST", "nothing was changed: boom") : undefined));
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Select a saved"));
    await choose(screen.getByRole("combobox"), /Local/);
    click("Compare");
    if (path.endsWith("update")) {
      await screen.findByRole("button", { name: "Update database" });
      click("Update database");
    }
    expect(await screen.findByRole("alert")).toHaveTextContent("nothing was changed: boom");
  });
});
