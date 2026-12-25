"use client";

import { create } from "zustand";
import { AUTH_STORAGE_KEY } from "@/lib/constants";
import type {
  AuthSession,
  User,
} from "@relatrix/contracts";

const STORAGE_KEY = AUTH_STORAGE_KEY;

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  expiresAt: string | null;
  hydrated: boolean;

  setSession: (session: AuthSession) => void;
  clearSession: () => void;
  hydrate: () => void;
}

interface PersistedSession {
  user: User;
  token: string;
  refreshToken: string;
  expiresAt: string;
}

function readStorage(): PersistedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    // An expired access token is fine: the API client renews it on the first
    // 401, and signs out only if the refresh token no longer works either
    return parsed.refreshToken ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorage(session: PersistedSession | null): void {
  if (typeof window === "undefined") return;
  if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(STORAGE_KEY);
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  refreshToken: null,
  expiresAt: null,
  hydrated: false,

  setSession: (session) => {
    writeStorage(session);
    set({
      user: session.user,
      token: session.token,
      refreshToken: session.refreshToken,
      expiresAt: session.expiresAt,
      hydrated: true,
    });
  },

  clearSession: () => {
    writeStorage(null);
    set({ user: null, token: null, refreshToken: null, expiresAt: null, hydrated: true });
  },

  hydrate: () => {
    const stored = readStorage();
    if (stored) {
      set({
        user: stored.user,
        token: stored.token,
        refreshToken: stored.refreshToken,
        expiresAt: stored.expiresAt,
        hydrated: true,
      });
    } else {
      set({ hydrated: true });
    }
  },
}));
