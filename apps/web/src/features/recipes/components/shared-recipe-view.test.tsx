import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { shop } from "@/test/fixtures";
import { click } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import { SharedRecipeView } from "./shared-recipe-view";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const recipe = { design: { ...shop(), description: "A shop" }, rows: { users: 5 }, seed: 9, today: "2026-01-02" };
function open(reply: (c: RecordedCall) => Response | undefined, isMine = false) {
  const { calls, handler } = recordCalls((c) => reply(c) ?? ok({ token: "tok", recipe, isMine, createdAt: "" } as never));
  server.use(handler);
  const onCopied = vi.fn();
  renderUi(<SharedRecipeView token="tok" onCopied={onCopied} />);
  return { calls, onCopied };
}

it("shows what is in it, and makes a copy with its settings", async () => {
  const { onCopied } = open((c) => (c.path.endsWith("/copy") ? ok({ schema: { ...shop({ id: "mine" }) }, recipe } as never) : undefined));
  expect(await screen.findByRole("heading", { name: "shop" })).toBeInTheDocument();
  expect(screen.getByText(/5 rows/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Switch the link off" })).not.toBeInTheDocument();
  click("Make a copy");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas/mine?panel=generate"));
  expect(onCopied).toHaveBeenCalledWith("mine", expect.objectContaining({ seed: 9 }));
});

it("lets its owner switch the link off, after a yes", async () => {
  const { calls } = open((c) => (c.method === "DELETE" ? ok({ id: "x" }) : undefined), true);
  fireEvent.click(await screen.findByRole("button", { name: "Switch the link off" }));
  expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  click("Switch off");
  await waitFor(() => expect(push).toHaveBeenCalledWith("/schemas"));
});

it("says when the link does not work", async () => {
  open(() => fail(404, "NOT_FOUND", "It may have been switched off."));
  expect(await screen.findByText("It may have been switched off.")).toBeInTheDocument();
});
