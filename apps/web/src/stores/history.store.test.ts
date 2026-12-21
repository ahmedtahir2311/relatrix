import { describe, expect, it, beforeEach } from "vitest";
import { useHistoryStore } from "./history.store";
import type { Schema } from "@relatrix/contracts";

const baseSchema = (overrides: Partial<Schema> = {}): Schema => ({
  id: "s",
  name: "test",
  description: null,
  version: 1,
  createdAt: "2026-04-30T00:00:00Z",
  updatedAt: "2026-04-30T00:00:00Z",
  tables: [],
  relationships: [],
  ...overrides,
});

describe("history store", () => {
  beforeEach(() => {
    useHistoryStore.setState({ bySchemaId: {}, applyingFromHistory: false });
  });

  it("records changes and undos in LIFO order", () => {
    const s = useHistoryStore.getState();
    const v1 = baseSchema({ name: "v1" });
    const v2 = baseSchema({ name: "v2" });
    s.recordChange(v1);
    s.recordChange(v2);
    expect(useHistoryStore.getState().canUndo("s")).toBe(true);

    const current = baseSchema({ name: "v3" });
    const undone = useHistoryStore.getState().undo(current);
    expect(undone?.name).toBe("v2");
    const undone2 = useHistoryStore.getState().undo(baseSchema({ name: "v2" }));
    expect(undone2?.name).toBe("v1");
  });

  it("redo replays the most-recently-undone state", () => {
    const s = useHistoryStore.getState();
    const v1 = baseSchema({ name: "v1" });
    s.recordChange(v1);
    const current = baseSchema({ name: "v2" });
    const undone = s.undo(current);
    expect(undone?.name).toBe("v1");
    const redone = useHistoryStore.getState().redo(undone!);
    expect(redone?.name).toBe("v2");
  });

  it("recordChange clears the redo stack", () => {
    const s = useHistoryStore.getState();
    s.recordChange(baseSchema({ name: "v1" }));
    s.undo(baseSchema({ name: "v2" }));
    expect(useHistoryStore.getState().canRedo("s")).toBe(true);
    useHistoryStore.getState().recordChange(baseSchema({ name: "v1.5" }));
    expect(useHistoryStore.getState().canRedo("s")).toBe(false);
  });

  it("ignores recordChange while applyingFromHistory is true", () => {
    const s = useHistoryStore.getState();
    s.setApplyingFromHistory(true);
    s.recordChange(baseSchema({ name: "ghost" }));
    expect(useHistoryStore.getState().canUndo("s")).toBe(false);
    s.setApplyingFromHistory(false);
  });

  it("caps history at the 50-snapshot limit", () => {
    const s = useHistoryStore.getState();
    for (let i = 0; i < 60; i++) {
      s.recordChange(baseSchema({ name: `v${i}` }));
    }
    const past = useHistoryStore.getState().bySchemaId["s"]?.past ?? [];
    expect(past.length).toBe(50);
    expect(past[0].name).toBe("v10");
    expect(past[past.length - 1].name).toBe("v59");
  });
});
