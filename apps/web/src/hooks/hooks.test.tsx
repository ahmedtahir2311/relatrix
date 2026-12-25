import { fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveBlob } from "@/lib/save-blob";
import { useAutoSave } from "./use-auto-save";
import { useKeyboardShortcuts, type ShortcutBinding } from "./use-keyboard-shortcuts";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useAutoSave", () => {
  function setup(delay?: number) {
    const save = vi.fn();
    return { save, ...renderHook(({ value }) => useAutoSave(value, save, delay), { initialProps: { value: "a" } }) };
  }

  it("does not save the value it started with", () => {
    const { save } = setup();
    vi.advanceTimersByTime(1000);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves once, with the last value, after a pause", () => {
    const { save, rerender } = setup();
    for (const value of ["b", "c", "d"]) {
      rerender({ value });
      vi.advanceTimersByTime(400);
    }
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(save.mock.calls).toEqual([["d"]]);
  });

  it("honours the delay and drops a pending save on unmount", () => {
    const { save, rerender, unmount } = setup(50);
    rerender({ value: "b" });
    vi.advanceTimersByTime(50);
    expect(save).toHaveBeenCalledTimes(1);
    rerender({ value: "c" });
    unmount();
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe("useKeyboardShortcuts", () => {
  function press(combo: string, event: KeyboardEventInit, extra: Partial<ShortcutBinding> = {}) {
    const handler = vi.fn();
    const { unmount } = renderHook(() => useKeyboardShortcuts([{ combo, handler, ...extra }]));
    const notPrevented = fireEvent.keyDown(document.body, event);
    unmount();
    return { fired: handler.mock.calls.length === 1, prevented: !notPrevented };
  }

  it.each([
    ["mod+z", { key: "z", ctrlKey: true }, true],
    ["mod+z", { key: "z", metaKey: true }, true],
    ["mod+z", { key: "z" }, false],
    ["mod+z", { key: "Z", ctrlKey: true, shiftKey: true }, false],
    ["mod+shift+z", { key: "Z", ctrlKey: true, shiftKey: true }, true],
    ["alt+n", { key: "n", altKey: true }, true],
    ["n", { key: "n", ctrlKey: true }, false],
    ["delete", { key: "Delete" }, true],
  ])("%s with %j → %s", (combo, event, expected) => {
    expect(press(combo, event).fired).toBe(expected);
  });

  it("prevents the browser's own action unless told not to", () => {
    expect(press("mod+s", { key: "s", ctrlKey: true }).prevented).toBe(true);
    expect(press("mod+s", { key: "s", ctrlKey: true }, { preventDefault: false }).prevented).toBe(false);
  });

  it("stays out of the way while typing", () => {
    const handler = vi.fn();
    renderHook(() => useKeyboardShortcuts([{ combo: "n", handler }]));
    const { container } = render(<><input /><textarea /><select /></>);
    for (const el of container.children) fireEvent.keyDown(el, { key: "n" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("uses the latest handler, only the first match, and stops on unmount", () => {
    const [old, current, second] = [vi.fn(), vi.fn(), vi.fn()];
    const { rerender, unmount } = renderHook(
      ({ handler }) => useKeyboardShortcuts([{ combo: "n", handler }, { combo: "n", handler: second }]),
      { initialProps: { handler: old } },
    );
    rerender({ handler: current });
    fireEvent.keyDown(document.body, { key: "n" });
    unmount();
    fireEvent.keyDown(document.body, { key: "n" });
    expect([old, current, second].map((f) => f.mock.calls.length)).toEqual([0, 1, 0]);
  });
});

describe("saveBlob", () => {
  it("downloads under the given name, then frees the URL", () => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    let clicked: { href: string; download: string } | undefined;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked = { href: this.href, download: this.download };
    });
    saveBlob(new Blob(["x"]), "shop.sql");
    expect(clicked).toEqual({ href: "blob:x", download: "shop.sql" });
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });
});
