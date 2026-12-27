"use client";

import { create } from "zustand";

interface LabState {
  /** Queries to test, which the SQL editor can add to. */
  queries: string[];
  setQueries: (queries: string[]) => void;
  addQuery: (sql: string) => void;
}

export const useLabStore = create<LabState>((set) => ({
  queries: [""],
  setQueries: (queries) => set({ queries }),
  addQuery: (sql) => set((s) => (s.queries.includes(sql) ? s : { queries: [...s.queries.filter((q) => q.trim()), sql] })),
}));
