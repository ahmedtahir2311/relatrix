import { SIDEBAR_STORAGE_KEY } from "@/lib/constants";
import { beforeEach, describe, expect, it } from "vitest";
import { AUTH_STORAGE_KEY } from "@/lib/constants";
import { session } from "@/test/fixtures";
import { useAuthStore } from "./auth.store";
import { useErrorStore } from "./error.store";
import { useUiStore } from "./ui.store";

describe("auth store", () => {
  const signedOut = { user: null, token: null, refreshToken: null, expiresAt: null };
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ ...signedOut, hydrated: false });
  });

  it("keeps a session across a reload", () => {
    const s = session();
    useAuthStore.getState().setSession(s);
    useAuthStore.setState({ ...signedOut, hydrated: false });
    useAuthStore.getState().hydrate();
    expect(useAuthStore.getState()).toMatchObject({ ...s, hydrated: true });
  });

  it("forgets everything on clearSession", () => {
    useAuthStore.getState().setSession(session());
    useAuthStore.getState().clearSession();
    expect(useAuthStore.getState()).toMatchObject({ ...signedOut, hydrated: true });
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it.each([null, "{broken", "{}"])("hydrates as signed out from %j", (stored) => {
    if (stored) localStorage.setItem(AUTH_STORAGE_KEY, stored);
    useAuthStore.getState().hydrate();
    expect(useAuthStore.getState()).toMatchObject({ ...signedOut, hydrated: true });
  });

  it("keeps a session whose access token expired but can be renewed", () => {
    useAuthStore.getState().setSession(session({ expiresAt: new Date(Date.now() - 1000).toISOString() }));
    useAuthStore.setState({ ...signedOut, hydrated: false });
    useAuthStore.getState().hydrate();
    expect(useAuthStore.getState().refreshToken).toBe("refresh-1");
  });
});

describe("error store", () => {
  it("shows the latest error and keeps the last 25, newest first", () => {
    useErrorStore.setState({ global: null, history: [] });
    for (let i = 0; i < 30; i++) useErrorStore.getState().push({ source: "api", error: { code: `E${i}`, message: "" } });
    const { global, history } = useErrorStore.getState();
    expect(global?.error.code).toBe("E29");
    expect(history).toHaveLength(25);
    expect([history[0].error.code, history[24].error.code]).toEqual(["E29", "E5"]);
    useErrorStore.getState().clear();
    expect(useErrorStore.getState().global).toBeNull();
    expect(useErrorStore.getState().history).toHaveLength(25);
  });
});

describe("ui store", () => {
  const ui = () => useUiStore.getState();

  it("toggles and sets the sidebar and shortcuts dialog", () => {
    ui().setSidebar(true);
    ui().toggleSidebar();
    expect(ui().sidebarOpen).toBe(false);
    // Read again when the app next opens
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("collapsed");
    ui().toggleSidebar();
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe("open");
    ui().setShortcutsDialog(false);
    ui().toggleShortcutsDialog();
    expect(ui().shortcutsDialogOpen).toBe(true);
  });

  it("opens a modal with its payload and clears both on close", () => {
    ui().openModal("estimate", { id: 1 });
    expect(ui()).toMatchObject({ activeModal: "estimate", modalPayload: { id: 1 } });
    ui().openModal("createSchema");
    expect(ui().modalPayload).toEqual({});
    ui().closeModal();
    expect(ui()).toMatchObject({ activeModal: null, modalPayload: {} });
  });
});

