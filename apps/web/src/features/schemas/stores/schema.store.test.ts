import { beforeEach, describe, expect, it } from "vitest";
import { shop } from "@/test/fixtures";
import { useHistoryStore } from "./history.store";
import { useSchemaEditorStore } from "./schema.store";

describe("schema editor store", () => {
  const editor = () => useSchemaEditorStore.getState();
  const selection = () => [editor().selectedTableId, editor().selectedColumnId, editor().selectedRelationshipId];
  beforeEach(() => editor().clearSelection());

  it("has one thing selected at a time", () => {
    editor().selectColumn("t", "c");
    expect(selection()).toEqual(["t", "c", null]);
    editor().selectRelationship("r");
    expect(selection()).toEqual([null, null, "r"]);
    editor().selectTable("t2");
    expect(selection()).toEqual(["t2", null, null]);
    editor().clearSelection();
    expect(selection()).toEqual([null, null, null]);
  });

  it("stages table positions until they are cleared", () => {
    editor().stagePosition("a", 1, 2);
    editor().stagePosition("b", 3, 4);
    editor().stagePosition("a", 5, 6);
    expect(editor().pendingTablePositions).toEqual({ a: { x: 5, y: 6 }, b: { x: 3, y: 4 } });
    editor().clearPendingPositions();
    expect(editor().pendingTablePositions).toEqual({});
  });

  it("remembers the viewport", () => {
    editor().setViewport({ x: 1, y: 2, zoom: 0.5 });
    expect(editor().viewport).toEqual({ x: 1, y: 2, zoom: 0.5 });
  });
});

describe("history store limits", () => {
  const history = () => useHistoryStore.getState();
  beforeEach(() => useHistoryStore.setState({ bySchemaId: {}, applyingFromHistory: false }));

  it("keeps the last 50 changes", () => {
    for (let i = 0; i < 60; i++) history().recordChange(shop({ name: `v${i}` }));
    expect(history().bySchemaId.s.past).toHaveLength(50);
    expect(history().bySchemaId.s.past[0].name).toBe("v10");
  });

  it("keeps schemas apart, and clears one", () => {
    history().recordChange(shop({ id: "a" }));
    history().recordChange(shop({ id: "b" }));
    history().clear("a");
    expect([history().canUndo("a"), history().canUndo("b"), history().canUndo("c")]).toEqual([false, true, false]);
  });

  it("records nothing while an undo is being applied", () => {
    history().setApplyingFromHistory(true);
    history().recordChange(shop());
    expect(history().canUndo("s")).toBe(false);
  });

  it("returns null with nothing to undo or redo", () => {
    expect(history().undo(shop())).toBeNull();
    expect(history().redo(shop())).toBeNull();
  });
});
