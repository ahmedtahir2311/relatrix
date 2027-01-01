import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { job, session, shop } from "@/test/fixtures";
import { click, pick, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer, type RecordedCall } from "@/test/server";
import AccountPage from "./account/page";
import GenerationsPage from "./generations/page";
import SchemasPage from "./schemas/page";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/" }));

const server = startServer();
function api(reply: (call: RecordedCall) => Response) {
  const { calls, handler } = recordCalls(reply);
  server.use(handler);
  return calls;
}
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.getState().setSession(session());
});

describe("schemas page", () => {
  const summary = { id: "s", name: "shop", description: null, version: 1, tableCount: 2, relationshipCount: 1, createdAt: job().createdAt, updatedAt: job().createdAt };

  it("lists, searches on the server and says when nothing matches", async () => {
    const calls = api((c) => ok(c.path.includes("search=zzz") ? [] : [summary]));
    renderUi(<SchemasPage />);
    expect(await screen.findByRole("link", { name: "shop" })).toHaveAttribute("href", "/schemas/s");
    expect(screen.getByText("2 tables, 1 relationship")).toBeInTheDocument();
    type("Search schemas", "zzz");
    expect(await screen.findByText("No schemas match “zzz”")).toBeInTheDocument();
    expect(calls.at(-1)?.path).toContain("search=zzz");
    click("Clear search");
    expect(await screen.findByRole("link", { name: "shop" })).toBeInTheDocument();
  });

  it("deletes after confirmation, naming what goes with it", async () => {
    let list = [summary];
    const calls = api((c) => {
      if (c.method === "DELETE") list = [];
      return ok(list);
    });
    renderUi(<SchemasPage />);
    await pick("Actions for shop", "Delete");
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Its 2 tables and 1 relationship will be deleted too");
    click("Delete schema");
    expect(await screen.findByText("No schemas yet")).toBeInTheDocument();
    expect(calls.some((c) => c.method === "DELETE" && c.path === "/schemas/s")).toBe(true);
  });

  it("leads from a card to generating and testing its schema", async () => {
    api(() => ok([summary]));
    renderUi(<SchemasPage />);
    fireEvent.keyDown(await screen.findByRole("button", { name: "Actions for shop" }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: "Generate data" })).toHaveAttribute("href", "/schemas/s?panel=generate");
    expect(screen.getByRole("menuitem", { name: "Test in the Lab" })).toHaveAttribute("href", "/lab?schemaId=s");
  });

  it("shows an error with a way to retry", async () => {
    let broken = true;
    api(() => (broken ? fail(500, "X", "down") : ok([summary])));
    renderUi(<SchemasPage />);
    await screen.findByText("Couldn’t load your schemas");
    broken = false;
    click(/again|retry/i);
    expect(await screen.findByRole("link", { name: "shop" })).toBeInTheDocument();
  });
});

describe("generations page", () => {
  const exportInfo = { format: "SQL", fileName: "shop.sql", fileSizeBytes: 1, downloadUrl: "/x" } as const;
  const jobs = [
    job({ id: "j-done", status: "completed", rowsGenerated: 20, exportInfo }),
    ...Array.from({ length: 10 }, (_, i) => job({ id: `j-${i}`, schemaName: `other${i}`, status: "failed" })),
  ];

  it("links each job, pages, and filters", async () => {
    api(() => ok(jobs.map((j) => ({ ...j }))));
    renderUi(<GenerationsPage />);
    expect(await screen.findByRole("link", { name: "shop" })).toHaveAttribute("href", "/generations/progress?jobId=j-done");
    expect(screen.getAllByRole("row")).toHaveLength(11);
    click(/next/i);
    expect(screen.getAllByRole("row")).toHaveLength(2);
    type("Search generations", "completed");
    expect(screen.getAllByRole("row")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "shop" })).toBeInTheDocument();
    type("Search generations", "zzz");
    expect(screen.getByText("No jobs match “zzz”")).toBeInTheDocument();
  });

  it("offers a download only for jobs with a file, and reports a failed one", async () => {
    api((c) => (c.path.endsWith("/export") ? fail(404, "NOT_FOUND", "Export expired") : ok(jobs.map((j) => ({ ...j })))));
    renderUi(<GenerationsPage />);
    await screen.findByRole("link", { name: "shop" });
    expect(screen.getAllByRole("button", { name: /^Download/ })).toHaveLength(1);
    click("Download shop.sql");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Download failed", expect.anything()));
  });

  it("makes a job again with its settings and other rows, but asks before it touches a database", async () => {
    const list = [jobs[0], job({ id: "j-seed", schemaName: "live", status: "completed", config: { ...jobs[0].config, exportFormat: "DIRECT_SEED", connectionId: "c1" } }), job({ id: "j-gone", schemaName: "gone", schemaId: null })];
    const calls = api((c) => (c.method === "POST" ? ok({ ...job({ id: "j-new" }) }) : ok(list)));
    const posts = () => calls.filter((c) => c.method === "POST");
    renderUi(<GenerationsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Regenerate shop" }));
    await waitFor(() => expect(posts()).toHaveLength(1));
    expect(posts()[0]).toMatchObject({ path: "/generation/start", body: { schemaId: "s", exportFormat: "SQL", batchSize: 10 } });
    expect(posts()[0].body).not.toHaveProperty("seed");
    click("Regenerate live");
    await screen.findByRole("alertdialog");
    expect(posts()).toHaveLength(1);
    click("Add rows");
    await waitFor(() => expect(posts()).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    click(/^Can’t regenerate/);
    expect(posts()).toHaveLength(2);
  });

  it("deletes a job only after confirmation", async () => {
    let list = [jobs[0]];
    const calls = api((c) => {
      if (c.method === "DELETE") list = [];
      return ok(list);
    });
    renderUi(<GenerationsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete shop" }));
    await screen.findByRole("alertdialog");
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    click("Delete generation");
    expect(await screen.findByText("No generation jobs yet")).toBeInTheDocument();
    expect(calls.find((c) => c.method === "DELETE")?.path).toBe("/generation/jobs/j-done/record");
  });

  it("starts from an empty list by picking a schema", async () => {
    api((c) => {
      if (c.path === "/schemas/s") return ok({ ...shop() });
      return ok(c.path.startsWith("/schemas") ? [{ id: "s", name: "shop", description: null, tableCount: 2 }] : []);
    });
    renderUi(<GenerationsPage />);
    await screen.findByText("No generation jobs yet");
    fireEvent.click(screen.getAllByRole("button", { name: "New generation" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: /^shop/ }));
    expect(await screen.findByLabelText("Rows for users")).toBeInTheDocument();
    click("Back");
    expect(screen.getByLabelText("Search schemas")).toBeInTheDocument();
  });
});

describe("account page", () => {
  it("saves a changed profile", async () => {
    const calls = api(() => ok({ ...session().user, name: "Ada L" }));
    renderUi(<AccountPage />);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    type("Full name", "Ada L");
    click("Save changes");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Profile updated"));
    expect(calls[0]).toMatchObject({ method: "PATCH", path: "/auth/me", body: { name: "Ada L" } });
    // Sending the address too would take back a change that waits
    expect(calls[0].body).not.toHaveProperty("email");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("shows a bad and a taken email under the field", async () => {
    api(() => fail(409, "CONFLICT", "An account with this email already exists"));
    renderUi(<AccountPage />);
    type("Email", "nope");
    click("Save changes");
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    type("Email", "bob@example.com");
    type("Your password", "right");
    click("Save changes");
    expect(await screen.findByText("An account with this email already exists")).toBeInTheDocument();
  });

  it("changes the password, stores the new session and clears the fields", async () => {
    const calls = api(() => ok({ ...session({ token: "access-2" }) }));
    renderUi(<AccountPage />);
    type("Current password", "old password");
    type("New password", "new password");
    type("Confirm new password", "different");
    click("Update password");
    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    type("Confirm new password", "new password");
    click("Update password");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Password changed"));
    expect(calls[0].body).toEqual({ currentPassword: "old password", newPassword: "new password" });
    expect(useAuthStore.getState().token).toBe("access-2");
    expect(screen.getByLabelText("Current password")).toHaveValue("");
  });

  it("points at a wrong current password", async () => {
    api(() => fail(400, "BAD_REQUEST", "Current password is incorrect"));
    renderUi(<AccountPage />);
    type("Current password", "bad");
    type("New password", "new password");
    type("Confirm new password", "new password");
    click("Update password");
    expect(await screen.findByText("Current password is incorrect")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toBeInvalid();
  });

  it("asks for the password before it changes the email", async () => {
    const calls = api(() => fail(400, "BAD_REQUEST", "This is not your password"));
    renderUi(<AccountPage />);
    expect(screen.queryByLabelText("Your password")).toBeNull();
    type("Email", "new@example.com");
    click("Save changes");
    expect(await screen.findByText("Enter your password to change your email")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    type("Your password", "wrong");
    click("Save changes");
    expect(await screen.findByText("This is not your password")).toBeInTheDocument();
    expect(screen.getByLabelText("Your password")).toBeInvalid();
    expect(calls[0].body).toEqual({ email: "new@example.com", currentPassword: "wrong" });
  });

  it("keeps showing the address that counts while a new one waits", async () => {
    api(() => ok({ ...session().user, pendingEmail: "new@example.com" }));
    renderUi(<AccountPage />);
    type("Email", "new@example.com");
    type("Your password", "right");
    click("Save changes");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Check your email", { description: expect.stringContaining("new@example.com") }));
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
  });

  it("deletes the account after the password, and leaves", async () => {
    const calls = api((c) => ((c.body as { password: string }).password === "right" ? ok({ ok: true }) : fail(400, "BAD_REQUEST", "This is not your password")));
    renderUi(<AccountPage />);
    click("Delete account");
    click("Delete my account");
    expect(await screen.findByText("Enter your password")).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    type("Your password", "wrong");
    click("Delete my account");
    expect(await screen.findByText("This is not your password")).toBeInTheDocument();
    expect(useAuthStore.getState().user).not.toBeNull();
    type("Your password", "right");
    click("Delete my account");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sign-in"));
    expect(calls.at(-1)).toMatchObject({ method: "POST", path: "/account/delete", body: { password: "right" } });
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("signs out and leaves", async () => {
    api(() => ok({ ok: true }));
    renderUi(<AccountPage />);
    click("Sign out");
    await waitFor(() => expect(nav.replace).toHaveBeenCalledWith("/sign-in"));
    expect(useAuthStore.getState().user).toBeNull();
  });
});
