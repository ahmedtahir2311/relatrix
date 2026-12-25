import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connection, shop } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { MigrationPanel } from "./migration-panel";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/lib/save-blob", () => ({ saveBlob }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const preview = { dialect: "postgresql", mode: "safe", totalStatements: 1, fullSql: "CREATE TABLE users ();", tables: [{ tableId: "users", tableName: "users", sql: "CREATE TABLE users ();" }] };
const exportInfo = { fileName: "shop.sql", fileSizeBytes: 1, downloadUrl: "/x" };

function open(schema = shop(), reply?: (c: RecordedCall) => Response | undefined) {
  const { calls, handler } = recordCalls((c) => {
    const custom = reply?.(c);
    if (custom) return custom;
    if (c.path.startsWith("/connections")) return ok([connection()]);
    if (c.path === "/migration/preview") return ok(preview);
    return ok({ id: "m1", tablesApplied: 2, exportInfo: (c.body as { format?: string } | undefined)?.format === "SQL_FILE" ? exportInfo : null });
  });
  server.use(handler);
  renderUi(<MigrationPanel schema={schema} />);
  return () => calls.filter((c) => c.method === "POST");
}

describe("MigrationPanel", () => {
  it("shows the SQL before it runs anything, then offers the file", async () => {
    const posts = open();
    click("Migrate");
    expect(await screen.findByRole("dialog")).toHaveTextContent("CREATE TABLE users ();");
    expect(posts().map((c) => c.path)).toEqual(["/migration/preview"]);
    click("Run migration");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Migration SQL ready", expect.anything()));
    expect(posts()[1]).toMatchObject({ path: "/migration/jobs", body: { format: "SQL_FILE", schemaId: "s", mode: "safe", dialect: "postgresql" } });
    toast.success.mock.calls[0][1].action.onClick();
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.anything(), "shop.sql"));
  });

  it("applies to the chosen connection in replace mode", async () => {
    const posts = open();
    click(/^Replace/);
    click(/Apply to database/);
    click("Migrate");
    expect(await screen.findByText("Select a connection to apply the migration")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await choose(screen.getByRole("combobox"), /Local/);
    click("Migrate");
    await screen.findByRole("dialog");
    expect(posts()[0].body).toMatchObject({ mode: "replace" });
    click("Run migration");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining("2 tables applied")));
    expect(posts()[1].body).toEqual({ format: "DIRECT_APPLY", schemaId: "s", mode: "replace", connectionId: "c1" });
  });

  it("runs nothing when cancelled", async () => {
    const posts = open();
    click("Preview DDL");
    await screen.findByRole("dialog");
    click("Cancel");
    expect(posts()).toHaveLength(1);
  });

  it("reports a failed preview and a failed run", async () => {
    let refuse = "/migration/preview";
    open(shop(), (c) => (c.path === refuse ? fail(400, "X", "boom") : undefined));
    click("Migrate");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Preview failed", { description: "boom" }));
    refuse = "/migration/jobs";
    click("Migrate");
    await screen.findByRole("dialog");
    click("Run migration");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Migration failed", { description: "boom" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("has nothing to migrate in an empty schema", () => {
    open(shop({ tables: [], relationships: [] }));
    expect(screen.getByRole("button", { name: "Migrate" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Preview DDL" })).toBeDisabled();
  });
});
