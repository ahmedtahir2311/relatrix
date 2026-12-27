import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Schema } from "@relatrix/contracts";
import { shop } from "@/test/fixtures";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { useSchemaEditorStore } from "../stores/schema.store";
import { CreateSchemaDialog } from "./create-schema-dialog";
import { RelationshipDialog } from "./relationship-dialog";
import { SqlDrawer } from "./sql-drawer";
import { ValidationBar } from "./validation-bar";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const server = startServer();
const click = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  push.mockReset();
  useSchemaEditorStore.getState().clearSelection();
});

describe("CreateSchemaDialog", () => {
  const submit = (name: string) => {
    fireEvent.change(within(screen.getByRole("dialog")).getAllByRole("textbox")[0], { target: { value: name } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^create/i }));
  };
  const open = () => {
    renderUi(<CreateSchemaDialog />);
    click(/new schema/i);
  };

  it("creates the schema and opens it", async () => {
    const { calls, handler } = recordCalls(() => ok({ ...shop({ id: "new" }) }));
    server.use(handler);
    open();
    submit("shop");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/new"));
    expect(calls[0]).toMatchObject({ method: "POST", path: "/schemas", body: { name: "shop" } });
  });

  it.each([["", /required/i], ["1st table", /letters, digits and underscores/i]])("refuses the name %j without asking the API", async (name, message) => {
    open();
    submit(name);
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("shows the API's objection to the name", async () => {
    server.use(recordCalls(() => fail(409, "CONFLICT", "That name is taken")).handler);
    open();
    submit("shop");
    expect(await screen.findByText("That name is taken")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("ValidationBar", () => {
  it("says a sound schema is valid", () => {
    renderUi(<ValidationBar schema={shop()} />);
    expect(screen.getByText(/schema valid/i)).toBeInTheDocument();
  });

  it("lists the issues and selects what one is about", () => {
    const s = shop();
    s.tables[0].columns[0].isPrimaryKey = false;
    renderUi(<ValidationBar schema={s} />);
    fireEvent.click(screen.getByText(/1 error/));
    fireEvent.click(screen.getAllByRole("button", { name: /primary key/i })[0]);
    expect(useSchemaEditorStore.getState().selectedTableId).toBe("users");
  });
});

describe("RelationshipDialog", () => {
  const draft = { sourceTableId: "orders", sourceColumnId: "orders.user_id", targetTableId: "users", targetColumnId: "users.id" };

  it("creates the relationship and closes", async () => {
    const { calls, handler } = recordCalls(() => ok({ ...shop() }));
    server.use(handler);
    const onClose = vi.fn();
    renderUi(<RelationshipDialog schema={shop()} draft={draft} onClose={onClose} />);
    click(/^create/i);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls[0]).toMatchObject({ path: "/schemas/s/relationships", body: { ...draft, relationshipType: "ONE_TO_MANY" } });
  });

  it("cannot relate columns of different types", () => {
    const s = shop();
    s.tables[1].columns[1].dataType = "INTEGER";
    renderUi(<RelationshipDialog schema={s} draft={draft} onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^create/i })).toBeDisabled();
  });

  it("says which side references which", () => {
    renderUi(<RelationshipDialog schema={shop()} draft={draft} onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveTextContent("orders.user_id references users.id");
  });
});

describe("SqlDrawer", () => {
  function run(sql: string, start = shop(), answer: (c: RecordedCall) => Response = (c) => ok({ ...start, ...(c.body as Schema) })) {
    const { calls, handler } = recordCalls(answer);
    server.use(handler);
    renderUi(<SqlDrawer open onClose={vi.fn()} schema={start} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: sql } });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", ctrlKey: true });
    return calls;
  }

  it("saves everything at once and says it is done", async () => {
    const calls = run("CREATE TABLE a (id SERIAL PRIMARY KEY); CREATE TABLE b (id INT, a_id INT REFERENCES a)");
    expect(await screen.findByText("Done. The canvas is up to date.")).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: "PUT", path: "/schemas/s" });
    const body = calls[0].body as Schema;
    expect(body.tables.map((t) => t.name)).toEqual(["users", "orders", "a", "b"]);
    expect(body.relationships).toHaveLength(2);
  });

  it("doesn't call it done when something was left out", async () => {
    run("CREATE TABLE a (id INT CHECK (id > 0)); SELECT 1");
    expect(await screen.findByText("The canvas is up to date, except for the marked lines.")).toBeInTheDocument();
    expect(screen.getByText("Left out: id: CHECK")).toBeInTheDocument();
    expect(screen.getByText("Not supported, skipped: SELECT 1")).toBeInTheDocument();
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
  });

  it("saves nothing when nothing changed", () => {
    const calls = run("DROP TABLE nope");
    expect(screen.getByText(/"nope" is not in this schema/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("says that nothing changed when the save is refused", async () => {
    run("CREATE TABLE a (id INT)", shop(), () => fail(400, "X", "Validation failed"));
    expect(await screen.findByText("Nothing was changed: Validation failed")).toBeInTheDocument();
  });
});
