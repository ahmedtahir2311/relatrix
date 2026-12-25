import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Schema } from "@relatrix/contracts";
import { column, relationship, shop, table } from "@/test/fixtures";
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
  /** Applies calls to a schema the way the API does. */
  function fakeApi(start: Schema) {
    let current = start;
    const apply = ({ method, path, body }: RecordedCall): Response => {
      const [, , , kind, id] = path.split("/");
      const data = body as Record<string, string>;
      let { tables, relationships } = current;
      if (method === "POST" && kind === "tables") tables = [...tables, table(data.name)];
      if (method === "PATCH" && kind === "tables") tables = tables.map((t) => (t.id === id ? { ...t, ...data } : t));
      if (method === "DELETE" && kind === "tables") tables = tables.filter((t) => t.id !== id);
      if (method === "POST" && kind === "columns") {
        const added = column(`${data.tableId}.${data.name}`, data);
        tables = tables.map((t) => (t.id === data.tableId ? { ...t, columns: [...t.columns, added] } : t));
      }
      if (method === "DELETE" && kind === "columns") tables = tables.map((t) => ({ ...t, columns: t.columns.filter((c) => c.id !== id) }));
      if (method === "POST" && kind === "relationships") {
        relationships = [...relationships, relationship(data.sourceColumnId, data.targetColumnId)];
      }
      current = { ...current, tables, relationships };
      return ok({ ...current });
    };
    return { ...recordCalls(apply), schema: () => current };
  }

  async function run(sql: string, start = shop({ tables: [], relationships: [] })) {
    const api = fakeApi(start);
    server.use(api.handler);
    renderUi(<SqlDrawer open onClose={vi.fn()} schema={start} />);
    const editor = screen.getByRole("textbox");
    fireEvent.change(editor, { target: { value: sql } });
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
    let seen = -1;
    await waitFor(() => {
      const settled = api.calls.length === seen;
      seen = api.calls.length;
      expect(settled).toBe(true);
    }, { interval: 60 });
    const find = (name: string) => api.schema().tables.find((t) => t.name === name);
    return { ...api, find };
  }

  it("creates tables, then links them, whatever their order", async () => {
    const { find, schema } = await run(`
      -- orders come first; users; do not exist yet
      CREATE TABLE IF NOT EXISTS orders (id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id), total DECIMAL(10,2) DEFAULT 0);
      CREATE TABLE "users" (id UUID PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE)`);
    expect(find("orders")?.columns).toMatchObject([
      { name: "id", dataType: "UUID", isPrimaryKey: true, isNullable: false },
      { name: "user_id", isForeignKey: true, isNullable: false },
      { name: "total", dataType: "DECIMAL", isNullable: true, defaultValue: "0" },
    ]);
    expect(find("users")?.columns[1]).toMatchObject({ name: "email", dataType: "VARCHAR", isUnique: true });
    expect(schema().relationships).toMatchObject([{ sourceColumnId: "orders.user_id", targetColumnId: "users.id" }]);
  });

  it.each([
    ["INT", "INTEGER"], ["smallint", "INTEGER"], ["INT8", "BIGINT"], ["NUMERIC(8,2)", "DECIMAL"], ["DOUBLE PRECISION", "DECIMAL"],
    ["BOOL", "BOOLEAN"], ["TIMESTAMPTZ", "TIMESTAMP"], ["TIMESTAMP WITH TIME ZONE", "TIMESTAMP"], ["CHARACTER VARYING", "VARCHAR"],
    ["BIGSERIAL", "SERIAL"], ["JSONB", "JSON"], ["geography", "TEXT"],
  ])("reads the type %s as %s", async (type, expected) => {
    const { find } = await run(`CREATE TABLE t (c ${type} NOT NULL)`);
    expect(find("t")?.columns).toMatchObject([{ name: "c", dataType: expected, isNullable: false }]);
  });

  it("alters and drops", async () => {
    const { find } = await run(
      "ALTER TABLE users ADD COLUMN age INT; ALTER TABLE users DROP COLUMN id; ALTER TABLE users RENAME TO people; DROP TABLE IF EXISTS orders",
      shop(),
    );
    expect(find("people")?.columns.map((c) => c.name)).toEqual(["age"]);
    expect(find("orders")).toBeUndefined();
  });

  it("skips table constraints", async () => {
    const { find } = await run("CREATE TABLE t (id INT, PRIMARY KEY (id), CONSTRAINT x CHECK (id > 0), FOREIGN KEY (id) REFERENCES y(id))");
    expect(find("t")?.columns.map((c) => c.name)).toEqual(["id"]);
  });

  it.each([
    ["SELECT 1", /Nothing to run|no valid ddl/i],
    ["DROP TABLE nope", /"nope" not found/],
    ["ALTER TABLE users DROP COLUMN nope", /"nope" not found/],
    ["CREATE TABLE t (id INT REFERENCES nope(id))", /could not find "t" → "nope"/],
  ])("explains why %s did nothing", async (sql, message) => {
    await run(sql, shop());
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("carries on after a statement the API refuses", async () => {
    const { calls, handler } = recordCalls((c) => (calls.length === 1 ? fail(400, "X", "Validation failed") : ok({ ...shop(), tables: [table((c.body as { name: string }).name)] })));
    server.use(handler);
    renderUi(<SqlDrawer open onClose={vi.fn()} schema={shop()} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "CREATE TABLE a (); CREATE TABLE b ();" } });
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter", metaKey: true });
    expect(await screen.findByText(/Error: Validation failed/)).toBeInTheDocument();
    expect(await screen.findByText(/CREATE TABLE b$/)).toBeInTheDocument();
  });

  // The constraint check matches the start of the column's name
  it("keeps columns whose names start with a keyword", async () => {
    const { find } = await run("CREATE TABLE t (unique_code TEXT, check_in DATE, index_no INT)");
    expect(find("t")?.columns.map((c) => c.name)).toEqual(["unique_code", "check_in", "index_no"]);
  });

  // Splits on the space (and comma) inside the quotes
  it("keeps a quoted default whole", async () => {
    const { find } = await run("CREATE TABLE t (label TEXT DEFAULT 'not set')");
    expect(find("t")?.columns[0].defaultValue).toBe("'not set'");
  });

  it("does not split or read into quoted text", async () => {
    const { find } = await run("CREATE TABLE t (a TEXT DEFAULT 'x, y (z', b TEXT DEFAULT 'NOT NULL UNIQUE', c INT)");
    expect(find("t")?.columns).toMatchObject([
      { name: "a", defaultValue: "'x, y (z'" },
      { name: "b", isNullable: true, isUnique: false },
      { name: "c", dataType: "INTEGER" },
    ]);
  });
});
