"use client";

import { create } from "zustand";
import type { AuthSession, User } from "@/types/auth.types";

const STORAGE_KEY = "reelatrix.auth";

interface AuthState {
  user: User | null;
  token: string | null;
  expiresAt: string | null;
  hydrated: boolean;

  setSession: (session: AuthSession) => void;
  clearSession: () => void;
  hydrate: () => void;
}

interface PersistedSession {
  user: User;
  token: string;
  expiresAt: string;
}

function readStorage(): PersistedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (new Date(parsed.expiresAt).getTime() < Date.now()) return null;
    return parsed;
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
  expiresAt: null,
  hydrated: false,

  setSession: (session) => {
    writeStorage(session);
    set({ user: session.user, token: session.token, expiresAt: session.expiresAt, hydrated: true });
  },

  clearSession: () => {
    writeStorage(null);
    set({ user: null, token: null, expiresAt: null, hydrated: true });
  },

  hydrate: () => {
    const stored = readStorage();
    if (stored) {
      set({ user: stored.user, token: stored.token, expiresAt: stored.expiresAt, hydrated: true });
    } else {
      set({ hydrated: true });
    }
  },
}));
