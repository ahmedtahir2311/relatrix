import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { session } from "@/test/fixtures";
import { renderUi } from "@/test/render";
import { ok, recordCalls, startServer } from "@/test/server";
import { ConfirmEmailNotice } from "./confirm-email-notice";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const server = startServer();

/** The API, with a user that changes like the real one. */
function signIn(changes: object) {
  let user = { ...session().user, ...changes };
  useAuthStore.getState().setSession(session({ user }));
  const { calls, handler } = recordCalls((c) => {
    if (c.method === "PATCH") user = { ...user, pendingEmail: null };
    return ok(c.path === "/auth/me" ? user : { ok: true });
  });
  server.use(handler);
  return { calls, confirm: () => { user = { ...user, mustConfirmEmail: false, pendingEmail: null }; } };
}
beforeEach(() => vi.clearAllMocks());

it("says nothing, and asks nothing, once the address is confirmed", () => {
  const { calls } = signIn({});
  renderUi(<ConfirmEmailNotice />);
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(calls).toHaveLength(0);
});

it("says what a new account can't do yet, and sends the link again", async () => {
  const { calls } = signIn({ mustConfirmEmail: true });
  renderUi(<ConfirmEmailNotice />);
  expect(screen.getByRole("complementary")).toHaveTextContent("link we sent to ada@example.com. Until then, you can’t connect");
  expect(screen.queryByRole("button", { name: /Keep/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Send it again" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Sent to ada@example.com"));
  expect(calls.map((c) => c.path)).toContain("/auth/confirm-email/resend");
});

it("leaves when the link was opened somewhere else", async () => {
  const { confirm } = signIn({ mustConfirmEmail: true });
  renderUi(<ConfirmEmailNotice />);
  confirm();
  fireEvent(window, new Event("visibilitychange"));
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
});

it("takes back a change of address", async () => {
  const { calls } = signIn({ pendingEmail: "new@example.com" });
  renderUi(<ConfirmEmailNotice />);
  expect(screen.getByRole("complementary")).toHaveTextContent("link we sent to new@example.com.");
  expect(screen.getByRole("complementary")).not.toHaveTextContent("Until then");
  fireEvent.click(screen.getByRole("button", { name: "Keep ada@example.com" }));
  await waitFor(() => expect(screen.queryByRole("complementary")).toBeNull());
  expect(calls.find((c) => c.method === "PATCH")).toMatchObject({ path: "/auth/me", body: { email: "ada@example.com" } });
});
