import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recipeSchema, type GenerationReport, type Recipe, type Schema } from "@relatrix/contracts";
import { column, connection, job, relationship, schema as makeSchema, table } from "@/test/fixtures";
import { choose, click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { useGenerationStore } from "../stores/generation.store";
import { GenerationPanel } from "./generation-panel";
import { ReportButton } from "./report-dialog";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
const saveBlob = vi.hoisted(() => vi.fn<(blob: Blob, name: string) => void>());
vi.mock("@/lib/save-blob", () => ({ saveBlob }));

const server = startServer();
beforeEach(() => {
  vi.clearAllMocks();
  useGenerationStore.setState({ tableRowCounts: {}, preset: null });
});

const uuid = (n: number) => `3f1c2a4e-8b7d-4c3a-9e1f-00000000000${n}`;
const [ORDERS, TOTAL, PLACED, SHIPPED, BUYER, USERS, USER] = [1, 2, 3, 4, 5, 6, 7].map(uuid);
const design = (): Schema =>
  makeSchema({
    tables: [
      table(USERS, [column(USER, { name: "id", isPrimaryKey: true })], { name: "users" }),
      table(ORDERS, [
        column(TOTAL, { name: "total", dataType: "DECIMAL" }), column(PLACED, { name: "placed_at", dataType: "TIMESTAMP" }),
        column(SHIPPED, { name: "shipped_at", dataType: "TIMESTAMP", isNullable: true }), column(BUYER, { name: "user_id", isForeignKey: true }),
      ], { name: "orders" }),
    ],
    relationships: [relationship("a.b", "c.d", { id: uuid(8), sourceTableId: ORDERS, sourceColumnId: BUYER, targetTableId: USERS, targetColumnId: USER })],
  });

function open(reply?: (c: RecordedCall) => Response | undefined) {
  const { calls, handler } = recordCalls((c) => reply?.(c) ?? (c.path.startsWith("/connections") ? ok([connection()]) : ok({ ...job().estimate! })));
  server.use(handler);
  renderUi(<GenerationPanel schema={design()} />);
  return () => calls.filter((c) => c.method === "POST");
}

describe("facts", () => {
  it("are sent once they are complete", async () => {
    const posts = open();
    click(/With an answer key/);
    click("Generate");
    expect(toast.error).toHaveBeenCalledWith("Add a fact first");
    await choose(screen.getByLabelText("Add a fact"), "Growth by month");
    click("Generate");
    expect(toast.error).toHaveBeenLastCalledWith("Finish or remove the facts that miss a choice");
    await choose(screen.getByLabelText("Table"), "orders");
    await choose(screen.getByLabelText("What grows"), "total");
    await choose(screen.getByLabelText("Add a fact"), "Some leave");
    await choose(screen.getByLabelText("Date"), "orders.shipped_at");
    await choose(screen.getByLabelText("Add a fact"), "A best seller");
    await choose(screen.getByLabelText("Best of"), "users, by its orders");
    click("Estimate");
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({
      realistic: true, difficult: 0,
      facts: [
        { type: "growth", tableId: ORDERS, amountColumnId: TOTAL, percent: 8, months: 12 },
        { type: "share", tableId: ORDERS, columnId: SHIPPED, percent: 5 },
        { type: "top", linkColumnId: BUYER, percent: 25 },
      ],
    }));
    click("Remove some leave");
    click("Estimate");
    await waitFor(() => expect((posts()[1]?.body as { facts: unknown[] }).facts).toHaveLength(2));
    // Not when another kind is chosen
    click(/^Realistic/);
    click("Estimate");
    await waitFor(() => expect(posts()[2]?.body).toMatchObject({ facts: [] }));
  });

  it("says why the API finds one impossible", async () => {
    open((c) => (c.path === "/generation/estimate" ? fail(400, "BAD_REQUEST", "orders needs at least 24 rows") : undefined));
    click("Generate");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Estimate failed", { description: "orders needs at least 24 rows" }));
  });
});

it("difficult data has a share", async () => {
  const posts = open();
  click(/^Difficult/);
  const share = screen.getByLabelText(/Share of difficult rows/);
  fireEvent.change(share, { target: { value: "30" } });
  fireEvent.blur(share);
  click("Estimate");
  await waitFor(() => expect(posts()[0]?.body).toMatchObject({ difficult: 30, facts: [] }));
});

describe("recipes", () => {
  it("are a file that the command accepts", async () => {
    open();
    click("Save as a recipe");
    fireEvent.click(await screen.findByRole("button", { name: "Download relatrix.json" }));
    const [blob, name] = saveBlob.mock.calls[0];
    expect(name).toBe("relatrix.json");
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(blob);
    });
    const saved = recipeSchema.parse(JSON.parse(text));
    expect(saved).toMatchObject({ relatrix: 1, seed: 42, rows: { users: 100, orders: 100 }, today: new Date().toISOString().slice(0, 10) });
    expect(text).not.toContain("schemaId");
  });

  it("make a link and files for Prisma", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    const posts = open((c) => {
      if (c.path === "/recipes") return ok({ token: "tok", isMine: true, createdAt: "", recipe: {} });
      return c.path === "/recipes/files" ? ok([{ name: "prisma/schema.prisma", content: "model" }]) : undefined;
    });
    click("Save as a recipe");
    fireEvent.click(await screen.findByRole("button", { name: "Make a link" }));
    expect(await screen.findByLabelText("Link to this recipe")).toHaveValue(`${window.location.origin}/recipes/tok`);
    click("Prisma");
    await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(expect.anything(), "schema.prisma"));
    expect(posts()[1].body).toMatchObject({ format: "prisma", dialect: "postgresql" });
    expect(toast.info).toHaveBeenCalled();
  });

  it("fill the panel after a copy", async () => {
    const recipe = recipeSchema.parse({
      relatrix: 1, design: { ...design(), description: null }, rows: { users: 7, orders: 40 }, seed: 9, today: "2026-01-02",
      facts: [{ type: "missing_day", tableId: ORDERS }],
    }) as Recipe;
    useGenerationStore.getState().applyPreset("s", recipe);
    const posts = open();
    expect(screen.getByRole("button", { name: /With an answer key/ })).toHaveAttribute("aria-pressed", "true");
    click("Estimate");
    await waitFor(() => expect(posts()[0]?.body).toMatchObject({ seed: 9, today: "2026-01-02", tableRowCounts: { [USERS]: 7, [ORDERS]: 40 }, facts: recipe.facts }));
  });
});

describe("the report of a job", () => {
  const report: GenerationReport = {
    answers: [{ type: "growth", question: "What is the total?", columns: ["month", "total"], rows: [["2026-05", "10.00"]], sql: "SELECT 1;" }],
    difficult: [{ table: "users", key: { id: "3" }, column: "name", test: "Right-to-left text" }], difficultTotal: 300,
    refusals: [{ table: "users", test: "The same id twice", sql: "INSERT", refused: true }, { table: "users", test: "No value for name", sql: "INSERT 2", refused: false }],
  };
  const show = async (r: GenerationReport) => {
    server.use(recordCalls(() => ok(r as never)).handler);
    renderUi(<ReportButton jobId="j1" name="shop" />);
    click("Report");
    await screen.findByRole("dialog");
  };

  it("has the answers, the rows, and the rule that is missing", async () => {
    await show(report);
    expect(await screen.findByRole("region", { name: "Answer key" })).toHaveTextContent(/What is the total\?.*2026-05.*10\.00/);
    const refuse = screen.getByRole("region", { name: "Rows to refuse" });
    expect(refuse).toHaveTextContent(/took 1 row it should not have.*No value for name/);
    expect(refuse).not.toHaveTextContent("The same id twice");
    expect(screen.getByRole("region", { name: "Difficult rows" })).toHaveTextContent(/300 difficult rows.*users 3.*Right-to-left text/);
    click("Download as JSON");
    expect(saveBlob).toHaveBeenCalledWith(expect.anything(), "shop-report.json");
  });

  it("says when the database refused everything it should", async () => {
    await show({ ...report, answers: [], difficult: [], difficultTotal: 0, refusals: [report.refusals[0]] });
    expect(await screen.findByText("Your database refused all 1.")).toBeInTheDocument();
  });
});
