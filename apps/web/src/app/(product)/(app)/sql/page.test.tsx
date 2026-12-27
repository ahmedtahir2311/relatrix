import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useLabStore } from "@/features/lab";
import { click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import SqlPage from "./page";

const push = vi.hoisted(() => vi.fn());
const nav = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams(nav.query) }));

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
  it("starts on the connection in the link", async () => {
    nav.query = "connectionId=c1";
    server.use(recordCalls(() => ok([connection])).handler);
    renderUi(<SqlPage />);
    nav.query = "";
    await waitFor(() => expect(screen.getByRole("combobox")).toHaveTextContent("Local"));
  });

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

  it("sends the query to the lab", async () => {
    await run(() => ok({ rows: [], fields: [], rowCount: 0, command: "SELECT", executionTimeMs: 3 }));
    click("Test on more data");
    expect(push).toHaveBeenCalledWith("/lab?kind=queries");
    expect(useLabStore.getState().queries).toEqual(["SELECT 1"]);
  });

  it("does not run blank SQL", async () => {
    const calls = await run(() => ok(null), "   ");
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(calls).toHaveLength(1);
  });
});
