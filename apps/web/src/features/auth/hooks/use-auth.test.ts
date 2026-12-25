import { act } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { useAuthStore } from "@/stores/auth.store";
import { session } from "@/test/fixtures";
import { renderHookUi } from "@/test/render";
import { fail, ok, startServer } from "@/test/server";
import { useChangePassword, useSignIn, useSignOut, useSignUp, useUpdateProfile } from "./use-auth";

const server = startServer();
const auth = () => useAuthStore.getState();

beforeEach(() => {
  localStorage.clear();
  auth().clearSession();
});

describe("auth hooks", () => {
  it.each([
    ["useSignIn", useSignIn, "/api/auth/sign-in"],
    ["useSignUp", useSignUp, "/api/auth/sign-up"],
    ["useChangePassword", useChangePassword, "/api/auth/change-password"],
  ])("%s stores the session it gets", async (_name, hook, path) => {
    server.use(http.post(path, () => ok({ ...session({ token: "new" }) })));
    const { result } = renderHookUi(hook as () => { mutateAsync: (body: unknown) => Promise<unknown> });
    await act(() => result.current.mutateAsync({}));
    expect(auth()).toMatchObject({ token: "new", user: { name: "Ada" } });
  });

  it("a failed sign-in leaves the user signed out", async () => {
    server.use(http.post("/api/auth/sign-in", () => fail(401, "UNAUTHORIZED", "Invalid email or password")));
    const { result } = renderHookUi(useSignIn);
    await act(async () => {
      await expect(result.current.mutateAsync({ email: "e", password: "p" })).rejects.toMatchObject({ message: "Invalid email or password" });
    });
    expect(auth().user).toBeNull();
  });

  it("signing out clears the session and everything cached for the user", async () => {
    server.use(http.post("/api/auth/sign-out", () => ok({ ok: true })));
    auth().setSession(session());
    const { result, queryClient } = renderHookUi(useSignOut);
    queryClient.setQueryData(["connections"], ["private"]);
    await act(() => result.current.mutateAsync());
    expect(auth().user).toBeNull();
    expect(queryClient.getQueryData(["connections"])).toBeUndefined();
  });

  it.each([
    ["the API fails", () => fail(500, "INTERNAL_ERROR", "Something went wrong")],
    ["the API can't be reached", () => HttpResponse.error()],
  ])("signs out on this device even when %s", async (_name, answer) => {
    server.use(http.post("/api/auth/sign-out", answer));
    auth().setSession(session());
    const { result, queryClient } = renderHookUi(useSignOut);
    queryClient.setQueryData(["connections"], ["private"]);
    await act(() => result.current.mutateAsync());
    expect(auth().user).toBeNull();
    // Nothing for the sign-in page to restore and send to the dashboard
    auth().hydrate();
    expect(auth().user).toBeNull();
    expect(queryClient.getQueryData(["connections"])).toBeUndefined();
  });

  it("a profile change updates the user and keeps the tokens", async () => {
    server.use(http.patch("/api/auth/me", () => ok({ ...session().user, name: "Ada L" })));
    auth().setSession(session());
    const { result } = renderHookUi(useUpdateProfile);
    await act(() => result.current.mutateAsync({ name: "Ada L" }));
    expect(auth()).toMatchObject({ user: { name: "Ada L" }, token: "access-1", refreshToken: "refresh-1" });
  });
});
