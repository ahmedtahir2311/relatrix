import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { shop } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import { useSchemaEditorStore } from "../stores/schema.store";
import { ColumnForm } from "./column-form";

const server = startServer();
const editor = () => useSchemaEditorStore.getState();

function open(reply = () => ok({ ...shop() }), schema = shop()) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  editor().selectColumn("orders", "orders.user_id");
  renderUi(<ColumnForm schema={schema} />);
  return calls;
}

const change = (current: string, value: string) => fireEvent.change(screen.getByDisplayValue(current), { target: { value } });

describe("ColumnForm", () => {
  beforeEach(() => editor().clearSelection());

  it("is closed until a column is selected", () => {
    renderUi(<ColumnForm schema={shop()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("saves the changes and closes", async () => {
    const calls = open();
    change("user_id", "buyer");
    await choose(screen.getAllByRole("combobox")[0], "INTEGER");
    click("Unique");
    click("Nullable");
    fireEvent.change(screen.getByPlaceholderText(/pending/), { target: { value: "0" } });
    click("Save column");
    await waitFor(() => expect(editor().selectedColumnId).toBeNull());
    expect(calls).toMatchObject([{
      method: "PATCH", path: "/schemas/s/columns/orders.user_id",
      body: { name: "buyer", dataType: "INTEGER", isUnique: true, isNullable: true, isPrimaryKey: false, defaultValue: "0" },
    }]);
  });

  it("refuses an invalid name without asking the API", async () => {
    const calls = open();
    change("user_id", "not valid");
    click("Save column");
    expect(await screen.findByRole("alert")).toHaveTextContent(/letters, digits and underscores/);
    expect(calls).toEqual([]);
  });

  it("shows the API's objection and stays open", async () => {
    open(() => fail(409, "CONFLICT", "Column name already exists"));
    click("Save column");
    expect(await screen.findByText("Column name already exists")).toBeInTheDocument();
    expect(editor().selectedColumnId).toBe("orders.user_id");
  });

  it("cancel changes nothing", () => {
    const calls = open();
    change("user_id", "x");
    click("Cancel");
    expect(editor().selectedColumnId).toBeNull();
    expect(calls).toEqual([]);
  });

  // The draft keeps the provider picked for the old type (text for an
  // INTEGER column, for example), and the select no longer shows it
  it("drops the fake data provider when the type no longer offers it", async () => {
    const calls = open();
    await choose(screen.getAllByRole("combobox")[0], "TEXT");
    const [typeSelect, provider] = screen.getAllByRole("combobox");
    await choose(provider, "lorem.paragraph");
    await choose(typeSelect, "INTEGER");
    click("Save column");
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ fakerProvider: null });
  });

  it("keeps a provider saved under an old name", async () => {
    const s = shop();
    s.tables[1].columns.find((c) => c.name === "user_id")!.fakerProvider = "datatype.uuid";
    const calls = open(undefined, s);
    click("Save column");
    await waitFor(() => expect(calls[0]?.body).toMatchObject({ fakerProvider: "datatype.uuid" }));
  });

  it("takes the user's own values, and keeps them when the type changes", async () => {
    const calls = open();
    await choose(screen.getAllByRole("combobox")[0], "VARCHAR");
    await choose(screen.getAllByRole("combobox")[1], "My own values");
    fireEvent.change(screen.getByLabelText("Values"), { target: { value: "1, 2, 2" } });
    await choose(screen.getAllByRole("combobox")[0], "INTEGER");
    click("Save column");
    await waitFor(() => expect(calls[0]?.body).toMatchObject({ dataType: "INTEGER", fakerProvider: "list:1, 2, 2" }));
  });

  it("saves no choice when no values were given", async () => {
    const calls = open();
    await choose(screen.getAllByRole("combobox")[1], "My own values");
    click("Save column");
    await waitFor(() => expect(calls[0]?.body).toMatchObject({ fakerProvider: null }));
  });

  it("links the labels to the inputs", () => {
    open();
    expect(screen.getByLabelText("Name")).toHaveValue("user_id");
    expect(screen.getByLabelText("Default value")).toBeInTheDocument();
  });
});
