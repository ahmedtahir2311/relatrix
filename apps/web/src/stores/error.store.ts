"use client";

import { create } from "zustand";
import type { ApiError } from "@relatrix/contracts";

interface ErrorEntry {
  id: string;
  ts: number;
  source: "api" | "ws" | "validation" | "client";
  error: ApiError | { code: string; message: string };
}

interface ErrorState {
  global: ErrorEntry | null;
  history: ErrorEntry[];

  push: (entry: Omit<ErrorEntry, "id" | "ts">) => void;
  clear: () => void;
}

export const useErrorStore = create<ErrorState>((set, get) => ({
  global: null,
  history: [],

  push: (entry) => {
    const e: ErrorEntry = {
      ...entry,
      id: Math.random().toString(36).slice(2, 10),
      ts: Date.now(),
    };
    set({ global: e, history: [e, ...get().history].slice(0, 25) });
  },
  clear: () => set({ global: null }),
}));
