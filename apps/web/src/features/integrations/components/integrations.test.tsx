import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import type { Integrations } from "@relatrix/contracts";
import { reportError } from "@/lib/error-tracking";
import { useCrashReports } from "../hooks/use-crash-reports";
import { IntegrationsView } from "./integrations-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const KEY = "sk-test-0123456789-WXYZ";
const savedAt = new Date().toISOString();
const none: Integrations = { ai: null, sandbox: null, email: null, errors: null, server: { sandbox: false, email: true, errorTracking: false } };

function open(start: Integrations, refuse?: string) {
  let data = start;
  const { calls, handler } = recordCalls((c) => {
    if (c.method !== "GET" && refuse) return fail(400, "BAD_REQUEST", refuse);
    if (c.method === "PUT" && c.path.endsWith("/ai")) data = { ...data, ai: { provider: "anthropic", keyEnd: "WXYZ", savedAt } };
    if (c.method === "PUT" && c.path.endsWith("/sandbox")) data = { ...data, sandbox: { host: "db.test", port: 5432, username: "postgres", ssl: false, savedAt } };
    if (c.method === "PUT" && c.path.endsWith("/email")) data = { ...data, email: { host: "smtp.test", port: 587, username: "me", from: "me@example.com", savedAt } };
    if (c.method === "PUT" && c.path.endsWith("/errors")) data = { ...data, errors: { host: "o1.ingest.sentry.io", projectId: "42", savedAt } };
    if (c.method === "DELETE") data = { ...data, ai: null };
    return ok({ ...data });
  });
  server.use(handler);
  renderUi(<IntegrationsView />);
  return () => calls.filter((c) => c.method !== "GET");
}

describe("IntegrationsView", () => {
  it("connects an AI service and shows only the end of the key", async () => {
    const writes = open(none);
    await screen.findByText("Yours");
    click("Connect AI");
    type("API key", "short");
    click("Check and save");
    expect(screen.getByRole("alert")).toHaveTextContent("too short");
    expect(writes()).toEqual([]);
    type("API key", KEY);
    click("Check and save");
    expect(await screen.findByText(/Anthropic \(Claude\), key ending in WXYZ/)).toBeInTheDocument();
    expect(writes()).toMatchObject([{ method: "PUT", path: "/integrations/ai", body: { provider: "anthropic", apiKey: KEY } }]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(KEY);
  });

  it("keeps the form open with the reason when a test database can't be used", async () => {
    const writes = open(none, "This server already holds other databases (shop).");
    await screen.findByText("Yours");
    click("Connect Test database");
    type("Address", "postgresql://db.test/postgres");
    click("Check and save");
    expect(screen.getByRole("alert")).toHaveTextContent("needs a user name and a password");
    type("Address", "postgresql://postgres:pw@db.test/postgres");
    click("Check and save");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("already holds other databases"));
    expect(writes()).toHaveLength(1);
    expect(screen.getByLabelText("Address")).toHaveValue("postgresql://postgres:pw@db.test/postgres");
  });

  it("disconnects after a yes", async () => {
    const writes = open({ ...none, ai: { provider: "openai", keyEnd: "WXYZ", savedAt } });
    expect(await screen.findByText(/OpenAI, key ending in WXYZ/)).toBeInTheDocument();
    click("Disconnect AI");
    expect(writes()).toEqual([]);
    click("Disconnect");
    expect(await screen.findByRole("button", { name: "Connect AI" })).toBeInTheDocument();
    expect(writes()).toMatchObject([{ method: "DELETE", path: "/integrations/ai" }]);
  });

  it("connects a mail server, and says what is missing first", async () => {
    const writes = open(none);
    await screen.findByText("Yours");
    click("Connect Email");
    type("Mail server", "smtp.test");
    click("Check and save");
    expect(screen.getByText("The user name is required")).toBeInTheDocument();
    expect(screen.getByText("Your Relatrix password is required")).toBeInTheDocument();
    expect(writes()).toEqual([]);
    type("User name", "me");
    type("Mail password", "mail-secret");
    type("Send from", "me@example.com");
    type("Your Relatrix password", "account-secret");
    click("Check and save");
    expect(await screen.findByText(/me@example.com through smtp.test:587/)).toBeInTheDocument();
    expect(writes()).toMatchObject([{ path: "/integrations/email", body: { host: "smtp.test", port: 587, username: "me", password: "mail-secret", from: "me@example.com", accountPassword: "account-secret" } }]);
    expect(document.body).not.toHaveTextContent("mail-secret");
  });

  it("connects error reports", async () => {
    const writes = open(none);
    await screen.findByText("Yours");
    click("Connect Error reports");
    type("DSN", "sentry.io/42");
    click("Check and save");
    expect(screen.getByRole("alert")).toHaveTextContent("Use a DSN like");
    type("DSN", "https://abc123@o1.ingest.sentry.io/42");
    click("Check and save");
    expect(await screen.findByText(/Project 42 at o1.ingest.sentry.io/)).toBeInTheDocument();
    expect(writes()).toMatchObject([{ path: "/integrations/errors", body: { dsn: "https://abc123@o1.ingest.sentry.io/42" } }]);
  });

  it("says whether the server already sends email", async () => {
    open(none);
    expect(await screen.findByText(/already reach you through this server/)).toBeInTheDocument();
  });
});

describe("useCrashReports", () => {
  // Vitest fails on an error event that nobody listens to
  const ignore = () => undefined;
  beforeEach(() => window.addEventListener("error", ignore));
  afterEach(() => window.removeEventListener("error", ignore));

  const crash = (error: unknown) => act(() => void window.dispatchEvent(Object.assign(new Event("error"), { error })));
  const Listener = () => (useCrashReports(), null);
  const start = async (errors: Integrations["errors"]) => {
    const { calls, handler } = recordCalls(() => ok({ ...none, errors }));
    server.use(handler);
    const view = renderUi(<Listener />);
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    return { view, reports: () => calls.filter((c) => c.path === "/integrations/errors/reports") };
  };

  it("passes each crash on once, without queries in addresses", async () => {
    const { view, reports } = await start({ host: "s.io", projectId: "1", savedAt });
    const error = new TypeError("Failed at https://app.test/reset?token=secret");
    crash(error);
    crash(error);
    act(() => reportError(new Error("from a boundary")));
    crash({ code: "NOT_FOUND", message: "an answer, not a crash" });
    await waitFor(() => expect(reports()).toHaveLength(2));
    expect(reports()[0].body).toMatchObject({ name: "TypeError", message: "Failed at https://app.test/reset", page: "/" });
    expect(JSON.stringify(reports())).not.toContain("secret");
    view.unmount();
    crash(new Error("after leaving"));
    await new Promise((r) => setTimeout(r, 30));
    expect(reports()).toHaveLength(2);
  });

  it("sends nothing when nothing is connected", async () => {
    const { reports } = await start(null);
    crash(new Error("quiet"));
    await new Promise((r) => setTimeout(r, 30));
    expect(reports()).toHaveLength(0);
  });
});
