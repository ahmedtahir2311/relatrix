import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { click, type } from "@/test/interact";
import { renderUi } from "@/test/render";
import { fail, ok, recordCalls, startServer } from "@/test/server";
import type { Integrations } from "@relatrix/contracts";
import { IntegrationsView } from "./integrations-view";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const server = startServer();
beforeEach(() => vi.clearAllMocks());

const KEY = "sk-test-0123456789-WXYZ";
const savedAt = new Date().toISOString();
const none: Integrations = { ai: null, sandbox: null, server: { sandbox: false, email: true, errorTracking: false } };

function open(start: Integrations, refuse?: string) {
  let data = start;
  const { calls, handler } = recordCalls((c) => {
    if (c.method !== "GET" && refuse) return fail(400, "BAD_REQUEST", refuse);
    if (c.method === "PUT" && c.path.endsWith("/ai")) data = { ...data, ai: { provider: "anthropic", keyEnd: "WXYZ", savedAt } };
    if (c.method === "PUT" && c.path.endsWith("/sandbox")) data = { ...data, sandbox: { host: "db.test", port: 5432, username: "postgres", ssl: false, savedAt } };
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

  it("says what the server has", async () => {
    open(none);
    await screen.findByText("On this server");
    const row = (name: string) => screen.getAllByRole("listitem").find((li) => li.textContent?.startsWith(name));
    expect(row("Email")).toHaveTextContent("On");
    expect(row("Shared test database")).toHaveTextContent("Not set up");
  });
});
