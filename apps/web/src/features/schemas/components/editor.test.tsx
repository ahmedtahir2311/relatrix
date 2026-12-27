import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { ReactFlowProvider, type Connection, type NodeChange } from "reactflow";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Schema } from "@relatrix/contracts";
import { shop, table } from "@/test/fixtures";
import { choose, click, pick, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { ok, recordCalls, startServer } from "@/test/server";
import { useHistoryStore } from "../stores/history.store";
import { useSchemaEditorStore } from "../stores/schema.store";
import { PropertyPanel } from "./property-panel";
import { SchemaCanvas } from "./schema-canvas";
import { TablePanel } from "./table-panel";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// jsdom has no layout, so the canvas itself is replaced by its props
interface FlowProps {
  nodes: Array<{ id: string; position: { x: number; y: number } }>;
  edges: Array<{ id: string; source: string; target: string }>;
  onNodesChange: (changes: NodeChange[]) => void;
  onConnect: (connection: Connection) => void;
  onEdgeClick: (event: unknown, edge: { id: string }) => void;
  onPaneClick: () => void;
}
const flow = vi.hoisted(() => ({ props: null as unknown }));
vi.mock("reactflow", async (original) => ({
  ...(await original<typeof import("reactflow")>()),
  default: (props: unknown) => { flow.props = props; return null; },
}));
const canvas = () => flow.props as FlowProps;

const server = startServer();
const editor = () => useSchemaEditorStore.getState();

function api() {
  const { calls, handler } = recordCalls(() => ok({ ...shop() }));
  server.use(handler);
  return calls;
}

beforeEach(() => {
  vi.clearAllMocks();
  editor().clearSelection();
  editor().clearPendingPositions();
  useHistoryStore.setState({ bySchemaId: {}, applyingFromHistory: false });
});

describe("TablePanel", () => {
  const open = (schema: Schema = shop(), onUndo = vi.fn()) => {
    renderUi(<TablePanel schema={schema} onUndo={onUndo} onDuplicate={vi.fn()} onGenerate={vi.fn()} onEdit={vi.fn()} collapsed={false} onToggle={vi.fn()} />);
    return onUndo;
  };

  it("adds tables and columns", async () => {
    const calls = api();
    editor().selectTable("orders");
    open();
    click("Add table");
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "POST", path: "/schemas/s/tables", body: { name: "new_table_3" } }));
    click("Add");
    await waitFor(() => expect(calls[1]).toMatchObject({ path: "/schemas/s/columns", body: { tableId: "orders", name: "column_3", dataType: "VARCHAR" } }));
  });

  it("selects a table, then a column", () => {
    editor().selectTable("orders");
    open();
    click(/^Foreign key\s*user_id/);
    expect(editor().selectedColumnId).toBe("orders.user_id");
    click(/^users/);
    expect([editor().selectedTableId, editor().selectedColumnId]).toEqual(["users", null]);
  });

  it("shows three actions on each table, and the rest in a menu", async () => {
    const calls = api();
    open();
    for (const name of ["Regenerate data for users", "Duplicate users", "Delete users"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    await pick("More for table users", "Add a column");
    await waitFor(() => expect(calls[0]).toMatchObject({ path: "/schemas/s/columns", body: { tableId: "users", name: "column_2" } }));
    expect(editor().selectedTableId).toBe("users");
  });

  it("deletes at once and offers to undo", async () => {
    const calls = api();
    const onUndo = open();
    click("Delete orders");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Deleted orders", expect.anything()));
    expect(calls[0]).toMatchObject({ method: "DELETE", path: "/schemas/s/tables/orders" });
    toast.success.mock.calls[0][1].action.onClick();
    expect(onUndo).toHaveBeenCalled();
  });

  // The name comes from the number of tables, so deleting one repeats a name
  it("gives a new table a name that is free", async () => {
    const calls = api();
    open(shop({ tables: [table("new_table_2")], relationships: [] }));
    click("Add table");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect((calls[0].body as { name: string }).name).not.toBe("new_table_2");
  });
});

describe("PropertyPanel", () => {
  const open = () => renderUi(<PropertyPanel schema={shop()} collapsed={false} onToggle={vi.fn()} />);

  it("asks for a selection", () => {
    open();
    expect(screen.getByText(/Select a table or relationship/)).toBeInTheDocument();
  });

  it("renames a table once, when the field is left", async () => {
    const calls = api();
    editor().selectTable("users");
    open();
    const name = screen.getByLabelText("Table name");
    type("Table name", "peo");
    type("Table name", "people");
    expect(calls).toHaveLength(0);
    fireEvent.blur(name);
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "PATCH", path: "/schemas/s/tables/users", body: { name: "people" } }));
  });

  it("refuses a bad name, and Escape brings the old one back", () => {
    const calls = api();
    editor().selectTable("users");
    open();
    const name = screen.getByLabelText("Table name");
    for (const [value, message] of [["1st", /don’t start with a digit/], ["  ", /Enter a name/]] as const) {
      type("Table name", value);
      fireEvent.keyDown(name, { key: "Enter" });
      expect(screen.getByRole("alert")).toHaveTextContent(message);
    }
    fireEvent.keyDown(name, { key: "Escape" });
    expect(name).toHaveValue("users");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it("changes the color and opens a column", async () => {
    const calls = api();
    editor().selectTable("users");
    open();
    click("Red");
    await waitFor(() => expect(calls[0]?.body).toEqual({ color: "#ef4444" }));
    click(/^Primary key/);
    expect(editor().selectedColumnId).toBe("users.id");
  });

  it("edits a relationship, naming the side that holds the key first", async () => {
    const calls = api();
    editor().selectRelationship("orders.user_id>users.id");
    open();
    expect(screen.getByText(/references/)).toHaveTextContent("orders.user_id references users.id");
    type("Max children", "9");
    fireEvent.blur(screen.getByLabelText("Max children"));
    await waitFor(() => expect(calls[0]?.body).toMatchObject({ maxCardinality: 9 }));
    await choose(screen.getByLabelText("On delete"), /^Restrict/);
    await waitFor(() => expect(calls[1]?.body).toMatchObject({ onDelete: "RESTRICT" }));
  });

  it("restores an earlier version from the history", async () => {
    const calls = api();
    useHistoryStore.getState().recordChange(shop({ name: "before", version: 4 }));
    open();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /History/ }), { button: 0 });
    fireEvent.click(await screen.findByRole("button", { name: "Restore version 4" }));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "PUT", path: "/schemas/s", body: { name: "before" } }));
  });
});

describe("SchemaCanvas", () => {
  const open = (schema: Schema = shop()) => renderUi(<ReactFlowProvider><SchemaCanvas schema={schema} onUndo={vi.fn()} /></ReactFlowProvider>);
  const key = (k: string) => fireEvent.keyDown(document.body, { key: k });

  it("draws an edge from the foreign key to the table it references", () => {
    open();
    expect(canvas().nodes.map((n) => n.id)).toEqual(["users", "orders"]);
    expect(canvas().edges).toMatchObject([{ source: "orders", target: "users" }]);
  });

  it("offers a relationship when two columns are joined, but not from half a connection", async () => {
    open();
    const join = { source: "orders", sourceHandle: "orders.user_id-s", target: "users", targetHandle: "users.id-t" };
    act(() => canvas().onConnect({ ...join, target: null }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    act(() => canvas().onConnect(join));
    expect(await screen.findByRole("dialog")).toHaveTextContent("orders.user_id");
  });

  it("selects an edge, and nothing when the background is clicked", () => {
    open();
    act(() => canvas().onEdgeClick({}, { id: "r" }));
    expect(editor().selectedRelationshipId).toBe("r");
    act(() => canvas().onPaneClick());
    expect(editor().selectedRelationshipId).toBeNull();
  });

  it("T adds a table under the pointer", async () => {
    const calls = api();
    open();
    key("t");
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "carts" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "POST", path: "/schemas/s/tables", body: { name: "carts" } }));
  });

  it("moves a table on screen while it is dragged", () => {
    open();
    act(() => canvas().onNodesChange([{ id: "users", type: "position", dragging: true, position: { x: 5, y: 6 } }]));
    expect(canvas().nodes[0].position).toEqual({ x: 5, y: 6 });
  });

  // React Flow 11 ends a drag with { dragging: false } and no position
  // (updateNodePositions(items, false, false) in @reactflow/core), and the
  // canvas skips changes without one: the move is lost on reload
  it("saves where a dragged table was dropped", async () => {
    const calls = api();
    open();
    act(() => canvas().onNodesChange([{ id: "users", type: "position", dragging: true, position: { x: 5, y: 6 } }]));
    act(() => canvas().onNodesChange([{ id: "users", type: "position", dragging: false }]));
    await waitFor(() => expect(calls[0]).toMatchObject({ method: "PATCH", body: { positionX: 5, positionY: 6 } }), { timeout: 200 });
  });
});
