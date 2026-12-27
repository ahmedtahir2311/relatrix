"use client";

import { create } from "zustand";
import { SIDEBAR_STORAGE_KEY } from "@/lib/constants";

type ModalKey = "createSchema" | "createConnection" | "estimate" | "columnEditor" | "relationship" | null;

interface UiState {
  /** The sidebar beside the page, on wide screens: with names, or icons only. Remembered. */
  sidebarOpen: boolean;
  /** The same navigation as an overlay, on narrow screens. */
  mobileNavOpen: boolean;
  shortcutsDialogOpen: boolean;
  activeModal: ModalKey;
  modalPayload: Record<string, unknown>;

  toggleSidebar: () => void;
  setSidebar: (open: boolean) => void;
  setMobileNav: (open: boolean) => void;
  toggleShortcutsDialog: () => void;
  setShortcutsDialog: (open: boolean) => void;
  openModal: (key: Exclude<ModalKey, null>, payload?: Record<string, unknown>) => void;
  closeModal: () => void;
}

function readSidebar(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== "collapsed";
  } catch {
    return true;
  }
}

function keepSidebar(open: boolean): { sidebarOpen: boolean } {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, open ? "open" : "collapsed");
  } catch {
    // Storage can be off: the choice then lasts until the page is closed
  }
  return { sidebarOpen: open };
}

export const useUiStore = create<UiState>((set) => ({
  // Only shown behind the session check, so never part of the HTML from the server
  sidebarOpen: readSidebar(),
  mobileNavOpen: false,
  shortcutsDialogOpen: false,
  activeModal: null,
  modalPayload: {},

  toggleSidebar: () => set((s) => keepSidebar(!s.sidebarOpen)),
  setSidebar: (open) => set(keepSidebar(open)),
  setMobileNav: (open) => set({ mobileNavOpen: open }),
  toggleShortcutsDialog: () => set((s) => ({ shortcutsDialogOpen: !s.shortcutsDialogOpen })),
  setShortcutsDialog: (open) => set({ shortcutsDialogOpen: open }),
  openModal: (key, payload = {}) => set({ activeModal: key, modalPayload: payload }),
  closeModal: () => set({ activeModal: null, modalPayload: {} }),
}));
