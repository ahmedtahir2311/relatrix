import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shop } from "@/test/fixtures";
import { click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { ok, recordCalls, startServer } from "@/test/server";
import { CreateSchemaDialog } from "./create-schema-dialog";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const server = startServer();
beforeEach(() => void push.mockReset());

const prisma = `model User { id Int @id @default(autoincrement()) \n posts Post[] }
model Post { id Int @id \n userId Int \n user User @relation(fields: [userId], references: [id]) \n data Bytes? }`;

function open() {
  const { calls, handler } = recordCalls(() => ok(shop({ id: "new" })));
  server.use(handler);
  renderUi(<CreateSchemaDialog />);
  click(/new schema/i);
  fireEvent.click(screen.getByRole("button", { name: /from your code/i }));
  return calls;
}
const input = () => screen.getByLabelText(/choose files|\.prisma|\.ts/i);
const give = (...files: File[]) => fireEvent.change(input(), { target: { files } });
const create = () => within(screen.getByRole("dialog")).getByRole("button", { name: /^create/i });

describe("a schema from a file", () => {
  it("shows what was found and what is different, then creates it", async () => {
    const calls = open();
    expect(create()).toBeDisabled();
    give(new File([prisma], "blog.prisma"));
    expect(await screen.findByText("Found 2 tables and 1 link")).toBeInTheDocument();
    expect(screen.getByText(/Post\.data: the type Bytes/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("blog")).toBeInTheDocument();
    fireEvent.click(create());
    await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/new"));
    expect(calls[0]).toMatchObject({ method: "POST", path: "/schemas", body: { name: "blog", design: { tables: [{ name: "User" }, { name: "Post" }], relationships: [{ onDelete: "RESTRICT" }] } } });
  });

  it("takes a dropped file, and keeps a name that was typed", async () => {
    open();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "mine" } });
    fireEvent.drop(screen.getByText(/choose files/i), { dataTransfer: { files: [new File(["CREATE TABLE a (id int)"], "shop.sql")] } });
    expect(await screen.findByText("Found 1 table and 0 links")).toBeInTheDocument();
    expect(screen.getByDisplayValue("mine")).toBeInTheDocument();
  });

  it("says when a file has no tables, or is too large", async () => {
    open();
    give(new File(["export const a = 1"], "utils.ts"));
    expect(await screen.findByRole("alert")).toHaveTextContent("There are no tables in utils.ts");
    expect(create()).toBeDisabled();
    const large = new File(["x"], "dump.sql");
    Object.defineProperty(large, "size", { value: 6_000_000 });
    give(large);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("more than 5 MB"));
  });
});
