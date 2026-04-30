import { describe, expect, it } from "vitest";
import { clamp, formatBytes, formatDuration, formatNumber, uid } from "./utils";

describe("utils", () => {
  it("formatBytes scales units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1.0 KB");
    expect(formatBytes(1024 * 1024 * 5)).toBe("5.0 MB");
  });

  it("formatDuration renders ms / s / m", () => {
    expect(formatDuration(50)).toBe("50ms");
    expect(formatDuration(1500)).toBe("1.5s");
    expect(formatDuration(60_000)).toBe("1m 0s");
    expect(formatDuration(3_660_000)).toBe("1h 1m");
  });

  it("formatNumber adds locale separators", () => {
    expect(formatNumber(1234567)).toMatch(/1.234.567|1,234,567/);
  });

  it("clamp keeps within range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(20, 0, 10)).toBe(10);
  });

  it("uid is unique-ish", () => {
    const a = uid();
    const b = uid();
    expect(a).not.toBe(b);
    expect(a.startsWith("id_")).toBe(true);
  });
});
