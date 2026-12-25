import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import SqlPage from "./page";

const server = startServer();
const connection = { id: "c1", name: "Local", dialect: "postgresql", host: "h", port: 5432, database: "shop", username: "u", ssl: false, status: "ok" };

async function run(reply: () => Response, sql = "  SELECT 1  ") {
  const { calls, handler } = recordCalls((c) => (c.path === "/connections" ? ok([connection]) : reply()));
  server.use(handler);
  renderUi(<SqlPage />);
  await waitFor(() => expect(calls).toHaveLength(1));
  const picker = screen.getByRole("combobox");
  await waitFor(() => expect(picker).toBeEnabled());
  fireEvent.keyDown(picker, { key: "ArrowDown" });
  fireEvent.keyDown(await screen.findByRole("option", { name: /Local/ }), { key: "Enter" });
  const editor = document.querySelector("textarea")!;
  fireEvent.change(editor, { target: { value: sql } });
  fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });
  return calls;
}

describe("SQL page", () => {
  it("runs the query on the chosen connection and shows the rows", async () => {
    const calls = await run(() =>
      ok({ rows: [{ id: 1, note: null }], fields: [{ name: "id" }, { name: "note" }], rowCount: 1, command: "SELECT", executionTimeMs: 3 }),
    );
    expect(await screen.findByRole("columnheader", { name: "note" })).toBeInTheDocument();
    expect(calls[1]).toMatchObject({ method: "POST", path: "/connections/c1/execute", body: { sql: "SELECT 1" } });
  });

  it("shows the database's error", async () => {
    await run(() => fail(400, "BAD_REQUEST", 'syntax error at or near "SELEC"'));
    expect(await screen.findByText(/syntax error at or near/)).toBeInTheDocument();
  });

  it("does not run blank SQL", async () => {
    const calls = await run(() => ok(null), "   ");
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls).toHaveLength(1);
  });
});
