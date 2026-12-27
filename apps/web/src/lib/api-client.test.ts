import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_STORAGE_KEY } from "@/lib/constants";
import { useAuthStore } from "@/stores/auth.store";
import { useErrorStore } from "@/stores/error.store";
import { session } from "@/test/fixtures";
import { fail, ok, startServer } from "@/test/server";
import { apiClient, queryClient, queryKeys } from "./api-client";

const server = startServer();
const authHeaders: Array<string | null> = [];

/** An endpoint that accepts only `token`, and a refresh endpoint. */
function protect(token: string, refresh: () => Response | Promise<Response>) {
  const refreshes: unknown[] = [];
  server.use(
    http.get("/api/thing", ({ request }) => {
      const header = request.headers.get("authorization");
      authHeaders.push(header);
      return header === `Bearer ${token}` ? ok("secret") : fail(401, "UNAUTHORIZED", "Authentication required");
    }),
    http.post("/api/auth/refresh", async ({ request }) => {
      refreshes.push(await request.json());
      return refresh();
    }),
  );
  return refreshes;
}

beforeEach(() => {
  localStorage.clear();
  authHeaders.length = 0;
  useAuthStore.setState({ user: null, token: null, refreshToken: null, expiresAt: null, hydrated: false });
  useErrorStore.setState({ global: null, history: [] });
  // jsdom reports the redirect to /sign-in as "not implemented: navigation"
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("requests", () => {
  it("send the stored access token", async () => {
    protect("access-1", () => ok(null));
    useAuthStore.getState().setSession(session());
    await expect(apiClient.get("/thing")).resolves.toMatchObject({ data: { data: "secret" } });
  });

  it.each([null, "{not json", "{}"])("go out without a token when storage holds %j", async (stored) => {
    if (stored) localStorage.setItem(AUTH_STORAGE_KEY, stored);
    protect("access-1", () => ok(null));
    await expect(apiClient.get("/thing")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(authHeaders).toEqual([null]);
  });
});

describe("errors", () => {
  it("reject with the API's error and record it", async () => {
    server.use(http.get("/api/thing", () => fail(404, "NOT_FOUND", "Schema not found")));
    await expect(apiClient.get("/thing")).rejects.toEqual({ code: "NOT_FOUND", message: "Schema not found" });
    expect(useErrorStore.getState().global).toMatchObject({ source: "api", error: { code: "NOT_FOUND" } });
  });

  it("reject when a 200 carries an error envelope", async () => {
    server.use(http.get("/api/thing", () => HttpResponse.json({ success: false, error: { code: "X", message: "m" } })));
    await expect(apiClient.get("/thing")).rejects.toEqual({ code: "X", message: "m" });
  });

  it("describe a response that is not ours, and a failed connection", async () => {
    server.use(http.get("/api/thing", () => new HttpResponse("Bad gateway", { status: 502 })));
    await expect(apiClient.get("/thing")).rejects.toMatchObject({ details: { status: 502 } });
    server.use(http.get("/api/thing", () => HttpResponse.error()));
    await expect(apiClient.get("/thing")).rejects.toMatchObject({ code: "ERR_NETWORK" });
  });
});

describe("an expired access token", () => {
  const renewed = session({ token: "access-2", refreshToken: "refresh-2" });

  it("is renewed and the request repeated", async () => {
    const refreshes = protect("access-2", () => ok({ ...renewed }));
    useAuthStore.getState().setSession(session());
    await expect(apiClient.get("/thing")).resolves.toMatchObject({ data: { data: "secret" } });
    expect(refreshes).toEqual([{ refreshToken: "refresh-1" }]);
    expect(useAuthStore.getState()).toMatchObject({ token: "access-2", refreshToken: "refresh-2" });
    expect(useErrorStore.getState().global).toBeNull();
  });

  it("is renewed once for parallel requests, since a refresh token works once", async () => {
    const refreshes = protect("access-2", async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      return ok({ ...renewed });
    });
    useAuthStore.getState().setSession(session());
    const all = await Promise.all([1, 2, 3].map(() => apiClient.get("/thing")));
    expect(all.map((r) => r.data.data)).toEqual(["secret", "secret", "secret"]);
    expect(refreshes).toHaveLength(1);
  });

  it("ends the session when it cannot be renewed, for every waiting request", async () => {
    protect("access-2", () => fail(401, "UNAUTHORIZED", "Refresh token has been revoked"));
    useAuthStore.getState().setSession(session());
    const all = await Promise.allSettled([1, 2].map(() => apiClient.get("/thing")));
    expect(all.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ["the connection drops", () => HttpResponse.error(), "ERR_NETWORK"],
    ["the server is restarting", () => new HttpResponse("Bad gateway", { status: 502 }), "ERR_BAD_RESPONSE"],
    ["there were too many requests", () => fail(429, "TOO_MANY_REQUESTS", "Slow down"), "TOO_MANY_REQUESTS"],
  ])("keeps the session when %s, and renews it at the next request", async (_case, answer, code) => {
    let works = false;
    const refreshes = protect("access-2", () => (works ? ok({ ...renewed }) : answer()));
    useAuthStore.getState().setSession(session());
    const all = await Promise.allSettled([1, 2].map(() => apiClient.get("/thing")));
    for (const r of all) expect(r).toMatchObject({ status: "rejected", reason: { code } });
    expect(useAuthStore.getState()).toMatchObject({ token: "access-1", refreshToken: "refresh-1" });
    expect(useErrorStore.getState().global).toMatchObject({ error: { code } });

    works = true;
    await expect(apiClient.get("/thing")).resolves.toMatchObject({ data: { data: "secret" } });
    expect(refreshes).toHaveLength(2);
  });

  it("is not renewed in a loop when the new token is refused too", async () => {
    const refreshes = protect("never", () => ok({ ...renewed }));
    useAuthStore.getState().setSession(session());
    await expect(apiClient.get("/thing")).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(refreshes).toHaveLength(1);
  });

  it("can be renewed again later", async () => {
    let n = 1;
    protect("access-3", () => ok({ ...session({ token: `access-${++n}` }) }));
    useAuthStore.getState().setSession(session());
    await expect(apiClient.get("/thing")).rejects.toBeDefined();
    await expect(apiClient.get("/thing")).resolves.toBeDefined();
  });
});

describe("queries", () => {
  const retry = queryClient.getDefaultOptions().queries!.retry as (count: number, error: unknown) => boolean;

  it("retry twice, but not for answers that will not change", () => {
    expect([0, 1, 2].map((n) => retry(n, { code: "ERR_NETWORK" }))).toEqual([true, true, false]);
    expect(retry(0, { code: "NOT_FOUND" })).toBe(false);
    expect(retry(0, { code: "VALIDATION_ERROR" })).toBe(false);
  });

  it("one schema's key starts with the list's, so invalidating the list covers both", () => {
    expect(queryKeys.schema("a").slice(0, 1)).toEqual(queryKeys.schemas());
    expect(queryKeys.generation("a").slice(0, 1)).toEqual(queryKeys.generations());
  });
});
