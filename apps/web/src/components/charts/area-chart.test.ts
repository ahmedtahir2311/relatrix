import { describe, expect, it } from "vitest";
import { niceTicks } from "./area-chart";

describe("niceTicks", () => {
  it.each([
    [0, [0, 1]],
    [1, [0, 1]],
    [3, [0, 1, 2, 3]],
    [9, [0, 5, 10]],
    [100, [0, 50, 100]],
  ])("covers %i with distinct whole numbers", (max, expected) => {
    expect(niceTicks(max)).toEqual(expected);
  });
});
