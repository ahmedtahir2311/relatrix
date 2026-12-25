import { describe, expect, it } from "vitest";
import { freeCopyName, freeNumberedName } from "./free-name";

const named = (...names: string[]) => names.map((name) => ({ name }));

describe("free names", () => {
  it("counts up from the start until a name is free", () => {
    expect(freeNumberedName("table_", 1, [])).toBe("table_1");
    expect(freeNumberedName("table_", 2, named("table_2", "table_3", "table_5"))).toBe("table_4");
  });

  it("numbers further copies", () => {
    expect(freeCopyName("users", named("users"))).toBe("users_copy");
    expect(freeCopyName("users", named("users", "users_copy"))).toBe("users_copy_2");
  });

  it("keeps a copy's name within 63 characters", () => {
    const long = "a".repeat(63);
    const first = freeCopyName(long, named(long));
    const second = freeCopyName(long, named(long, first));
    expect([first.length, second.length]).toEqual([63, 63]);
    expect(second).not.toBe(first);
  });
});
