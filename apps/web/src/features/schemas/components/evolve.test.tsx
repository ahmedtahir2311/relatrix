import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { designFromDraft, type SchemaVersion } from "@relatrix/contracts";
import { queryKeys } from "@/lib/api-client";
import { connection, shop } from "@/test/fixtures";
import { choose, click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { CreateSchemaDialog } from "./create-schema-dialog";
import { ImportSchemaDialog } from "./import-schema-dialog";
import { VersionsDrawer } from "./versions-drawer";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
const CONNECTION_ID = "3f1c2a4e-8b7d-4c3a-9e1f-2a6b5c4d3e2f";
beforeEach(() => vi.clearAllMocks());

function answer(reply: (c: RecordedCall) => Response) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  return () => calls.filter((c) => c.method === "POST");
}

describe("CreateSchemaDialog", () => {
  it("starts from a ready-made design", async () => {
    const posts = answer(() => ok({ ...shop({ id: "new" }) }));
    renderUi(<CreateSchemaDialog />);
    click("New schema");
    expect(screen.getByRole("radio", { name: /Empty/ })).toBeChecked();
    // The templates stay out of the way until their section is opened
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    click(/Import from a template/);
    fireEvent.click(screen.getByRole("radio", { name: /^ERP/ }));
    expect(screen.getByRole("list", { name: "What is in ERP" })).toHaveTextContent("Human resources");
    expect(screen.getByLabelText("Name")).toHaveValue("erp");
    // Another template brings its own name, but a typed one stays
    fireEvent.click(screen.getByRole("radio", { name: /^Warehouse management/ }));
    expect(screen.getByLabelText("Name")).toHaveValue("warehouse");
    type("Name", "depot");
    fireEvent.click(screen.getByRole("radio", { name: /^Global retail CRM/ }));
    click("Create schema");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/new"));
    expect(posts()[0].body).toMatchObject({ name: "depot", template: "crm" });
  });

  it("goes back to empty when a section that was chosen is closed", () => {
    renderUi(<CreateSchemaDialog />);
    click("New schema");
    click(/Import from your code/);
    expect(screen.getByRole("radio", { name: /Empty/ })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Create schema" })).toBeDisabled();
    click(/Import from your code/);
    expect(screen.getByRole("radio", { name: /Empty/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Create schema" })).toBeEnabled();
  });

  it("creates the schema from a description, with the draft's name unless there is one", async () => {
    const draft = { provider: "openai", name: "gym", description: "A gym.", ...designFromDraft([{ name: "members", columns: [] }, { name: "classes", columns: [{ name: "title", dataType: "VARCHAR", isPrimaryKey: false, isRequired: true, isUnique: false, defaultValue: null, values: null, provider: null, references: null }] }]) };
    const ai = { provider: "openai", keyEnd: "WXYZ", savedAt: "2026-12-01T00:00:00Z" };
    const posts = answer((c) => (c.path === "/integrations" ? ok({ ai, sandbox: null, server: {} }) : c.path === "/assistant/draft" ? ok(draft as never) : ok({ ...shop({ id: "new" }) })));
    renderUi(<CreateSchemaDialog />);
    click("New schema");
    screen.getByRole("radio", { name: /Describe it/ }).click();
    await screen.findByLabelText("What should it keep track of?");
    // Nothing to create yet
    expect(screen.getByRole("button", { name: "Create schema" })).toBeDisabled();
    type("What should it keep track of?", "A gym with classes");
    click("Draft the tables");
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue("gym"));
    type("Name", "my_gym");
    click("Create schema");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/new"));
    expect(posts()[1]).toMatchObject({ path: "/schemas", body: { name: "my_gym", description: "A gym.", design: { tables: [{ name: "classes" }] } } });
    expect(posts()[1].body).not.toHaveProperty("template");
  });
});

describe("ImportSchemaDialog", () => {
  const open = (reply: (c: RecordedCall) => Response, connections = [connection({ id: CONNECTION_ID, database: "2nd-shop" })]) => {
    const posts = answer((c) => (c.path.startsWith("/connections") ? ok(connections) : reply(c)));
    renderUi(<ImportSchemaDialog />);
    click("Import a database");
    return posts;
  };
  const pick = async () => {
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Select a saved connection"));
    await choose(screen.getByRole("combobox"), /Local/);
  };

  it("suggests a name a schema can have, imports, and opens the schema", async () => {
    const posts = open(() => ok({ schema: { ...shop({ id: "new" }) }, notes: [] }));
    await pick();
    expect(screen.getByLabelText("Schema name")).toHaveValue("_2nd_shop");
    click("Import");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/new"));
    expect(posts()).toMatchObject([{ path: "/schemas/import", body: { connectionId: CONNECTION_ID, name: "_2nd_shop" } }]);
  });

  it("shows what was left out before it goes on", async () => {
    open(() => ok({ schema: { ...shop({ id: "new" }) }, notes: ["users: mood became TEXT."] }));
    await pick();
    click("Import");
    expect(await screen.findByText("users: mood became TEXT.")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Imported 2 tables" })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    click("Open the schema");
    expect(push).toHaveBeenCalledWith("/schemas/new");
  });

  it("needs a connection and a name", async () => {
    const posts = open(() => ok(null));
    click("Import");
    expect(await screen.findByText("Select a connection")).toBeInTheDocument();
    expect(screen.getByText("Schema name is required")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it("says why the database could not be read", async () => {
    open(() => fail(400, "BAD_REQUEST", "Could not read the database: timeout"));
    await pick();
    click("Import");
    expect(await screen.findByRole("alert")).toHaveTextContent("timeout");
    expect(push).not.toHaveBeenCalled();
  });

  it("points to the connections page when there is none", async () => {
    open(() => ok(null), []);
    expect(await screen.findByRole("link", { name: "Connections page" })).toHaveAttribute("href", "/connections");
  });
});

describe("VersionsDrawer", () => {
  const version = (overrides: Partial<SchemaVersion> = {}): SchemaVersion => ({
    id: "v1", version: 1, reason: "saved", label: "First", tableCount: 2, createdAt: new Date().toISOString(), ...overrides,
  });
  const open = (reply?: (c: RecordedCall) => Response | undefined, list = [version()]) => {
    const posts = answer((c) => reply?.(c) ?? (c.method === "GET" ? ok(list as never) : ok(null)));
    return { posts, ...renderUi(<VersionsDrawer schema={shop()} open onClose={() => undefined} />) };
  };

  it("asks for nothing until it is opened", () => {
    const { calls, handler } = recordCalls();
    server.use(handler);
    renderUi(<VersionsDrawer schema={shop()} open={false} onClose={() => undefined} />);
    expect(calls).toHaveLength(0);
  });

  it("saves the design under a name", async () => {
    const { posts } = open(undefined, []);
    expect(await screen.findByText(/No versions yet/)).toBeInTheDocument();
    click("Save version");
    expect(await screen.findByText("Give the version a name")).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    type("Save this design as", "Before");
    click("Save version");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Version saved"));
    expect(posts()).toMatchObject([{ path: "/schemas/s/versions", body: { label: "Before" } }]);
    expect(screen.getByLabelText("Save this design as")).toHaveValue("");
  });

  it("shows what changed since a version, and hides it again", async () => {
    const { posts } = open((c) =>
      c.path === "/migration/compare"
        ? ok({ dialect: "postgresql", notes: [], fullSql: "X;", fingerprint: "f", changes: [{ table: "users", summary: "Add age", risk: "safe" }] })
        : undefined,
    );
    const toggle = await screen.findByRole("button", { name: "Changes since First" });
    toggle.click();
    expect(await screen.findByText("Add age")).toBeInTheDocument();
    expect(posts()[0]).toMatchObject({ path: "/migration/compare", body: { schemaId: "s", versionId: "v1" } });
    toggle.click();
    await waitFor(() => expect(screen.queryByText("Add age")).not.toBeInTheDocument());
    expect(posts()).toHaveLength(1);
  });

  it("goes back, and puts the restored design on screen", async () => {
    const { posts, queryClient } = open((c) => (c.path.endsWith("/restore") ? ok({ ...shop({ name: "older" }) }) : undefined));
    (await screen.findByRole("button", { name: "Go back to First" })).click();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Back to First", expect.anything()));
    expect(posts()[0].path).toBe("/schemas/s/versions/v1/restore");
    expect(queryClient.getQueryData(queryKeys.schema("s"))).toMatchObject({ name: "older" });
  });

  it("reports a list, a comparison and a restore that fail", async () => {
    open((c) => (c.method === "POST" ? fail(400, "X", "boom") : undefined));
    const item = (await screen.findByText("First")).closest("li")!;
    for (const button of within(item).getAllByRole("button")) button.click();
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(toast.error).toHaveBeenCalledWith("Couldn’t go back", { description: "boom" });
  });

  it("offers to try again when the list fails", async () => {
    open(() => fail(500, "X", "boom"));
    expect(await screen.findByText("Couldn’t load the versions")).toBeInTheDocument();
  });
});
