import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shop } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { ExportDialog } from "./export-dialog";

const saveBlob = vi.hoisted(() => vi.fn());
vi.mock("@/lib/save-blob", () => ({ saveBlob }));
const server = startServer();
beforeEach(() => void saveBlob.mockReset());

function open(reply: (c: RecordedCall) => Response = () => ok([{ name: "prisma/schema.prisma", content: "model Orders {}" }])) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  renderUi(<ExportDialog open onOpenChange={() => undefined} schema={shop()} />);
  return calls;
}

describe("ExportDialog", () => {
  it("shows the file, copies it and saves it under its own name", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const calls = open();
    expect(await screen.findByText("model Orders {}")).toBeInTheDocument();
    expect(calls[0]).toMatchObject({ method: "GET", path: "/schemas/s/code?format=prisma&dialect=postgresql" });
    click(/copy/i);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("model Orders {}"));
    click("Download");
    expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), "schema.prisma");
  });

  it("lets the user look through several files, or take them all", async () => {
    open(() => ok([{ name: "app/Models/Orders.php", content: "class Orders" }, { name: "app/Models/Customers.php", content: "class Customers" }]));
    expect(await screen.findByText("class Orders")).toBeInTheDocument();
    await choose(screen.getByLabelText(/file/i), "app/Models/Customers.php");
    expect(await screen.findByText("class Customers")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /download all 2/i }));
    expect(saveBlob.mock.calls.map((c) => c[1])).toEqual(["Orders.php", "Customers.php"]);
  });

  it("does not ask for a database when the diagram is the same for both", async () => {
    open();
    await screen.findByText("model Orders {}");
    expect(screen.getByLabelText("Database")).toBeInTheDocument();
    await choose(screen.getByLabelText("Format"), "Mermaid");
    await waitFor(() => expect(screen.queryByLabelText("Database")).not.toBeInTheDocument());
  });

  it("says why when it can't", async () => {
    open(() => fail(404, "NOT_FOUND", "Schema not found"));
    expect(await screen.findByText("Couldn’t write the files")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download" })).toBeDisabled();
  });
});
