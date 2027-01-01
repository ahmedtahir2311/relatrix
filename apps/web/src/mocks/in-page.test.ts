import axios from "axios";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schemas from "@/features/schemas/api/schemas.api";
import * as integrations from "@/features/integrations/api/integrations.api";
import { apiClient } from "@/lib/api-client";
import { DEMO_STORAGE_KEY } from "@/lib/demo";
import { startServer } from "@/test/server";
import { answerInPage } from "./in-page";

// No handlers: a request that reaches the network fails the test
startServer();

const before = [axios, apiClient].map((c) => ({ adapter: c.defaults.adapter, env: c.defaults.env }));
beforeAll(answerInPage);
afterAll(() => [axios, apiClient].forEach((c, i) => Object.assign(c.defaults, before[i])));
beforeEach(() => localStorage.clear());

describe("the demo in the page", () => {
  it("answers without the network, and keeps what changed", async () => {
    const network = vi.spyOn(globalThis, "fetch");
    const { data: created } = await schemas.createSchema({ name: "no_network" });
    await expect(schemas.getSchema(created.id)).resolves.toMatchObject({ data: { name: "no_network" } });
    expect(localStorage.getItem(DEMO_STORAGE_KEY)).toContain("no_network");
    expect(network).not.toHaveBeenCalled();
  });

  it("passes the demo's own refusals on", async () => {
    await expect(schemas.getSchema("0d9c1f3e-0000-4000-8000-000000000000")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses what it doesn't know instead of asking a server", async () => {
    await expect(apiClient.get("/not-there")).rejects.toMatchObject({ code: "NOT_IN_DEMO" });
  });

  it("connects and disconnects email and error reports", async () => {
    await integrations.saveEmail({ host: "smtp.test", username: "me", password: "mail-secret", from: "me@example.com", accountPassword: "x" });
    const { data } = await integrations.saveErrors({ dsn: "https://abc@o1.ingest.sentry.io/42" });
    expect(data).toMatchObject({ email: { host: "smtp.test", port: 587 }, errors: { host: "o1.ingest.sentry.io", projectId: "42" } });
    expect(localStorage.getItem(DEMO_STORAGE_KEY)).not.toContain("mail-secret");
    await integrations.removeIntegration("email");
    await integrations.removeIntegration("errors");
    expect((await integrations.getIntegrations()).data).toMatchObject({ email: null, errors: null });
  });

  it("also renews a session by itself", async () => {
    const refused = await axios.post("/api/auth/refresh", { refreshToken: "x" }, { validateStatus: () => true });
    expect(refused.data).toHaveProperty("success");
  });
});

describe("the address of the API", () => {
  const load = async (mocks: string) => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:8085/api");
    vi.stubEnv("NEXT_PUBLIC_WS_URL", "http://localhost:8085");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCKS", mocks);
    const { API_BASE_URL } = await import("@/lib/api-client");
    const { contentSecurityPolicy } = await import("@/lib/content-security-policy");
    const policy = contentSecurityPolicy();
    vi.unstubAllEnvs();
    return { API_BASE_URL, policy };
  };

  it("is ignored in the demo, whatever the settings say", async () => {
    const demo = await load("true");
    expect(demo.API_BASE_URL).toBe("/api");
    expect(demo.policy).not.toContain("8085");
    const real = await load("false");
    expect(real.API_BASE_URL).toBe("http://localhost:8085/api");
    expect(real.policy).toContain("8085");
  });
});
