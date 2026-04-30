"use client";

import { create } from "zustand";

type ModalKey = "createSchema" | "createConnection" | "estimate" | "columnEditor" | "relationship" | null;

interface UiState {
  sidebarOpen: boolean;
  activeModal: ModalKey;
  modalPayload: Record<string, unknown>;

  toggleSidebar: () => void;
  setSidebar: (open: boolean) => void;
  openModal: (key: Exclude<ModalKey, null>, payload?: Record<string, unknown>) => void;
  closeModal: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: true,
  activeModal: null,
  modalPayload: {},

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebar: (open) => set({ sidebarOpen: open }),
  openModal: (key, payload = {}) => set({ activeModal: key, modalPayload: payload }),
  closeModal: () => set({ activeModal: null, modalPayload: {} }),
}));
