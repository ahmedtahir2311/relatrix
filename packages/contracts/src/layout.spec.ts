import { describe, expect, it } from 'vitest';
import { freeSpot } from './layout';

describe('freeSpot', () => {
  it('fills rows of four without covering a table', () => {
    const placed: Array<{ positionX: number; positionY: number; columns: unknown[] }> = [];
    for (let i = 0; i < 9; i++) placed.push({ ...freeSpot(placed, 3), columns: [1, 2, 3] });
    expect(new Set(placed.map((p) => `${p.positionX},${p.positionY}`)).size).toBe(9);
    expect(placed.slice(0, 5).map((p) => p.positionX)).toEqual([0, 340, 680, 1020, 0]);
    expect(placed[4].positionY).toBeGreaterThanOrEqual(110 + 3 * 34);
  });

  it('starts where the tables are, and goes round one that is in the way', () => {
    const at = (positionX: number, positionY: number) => ({ positionX, positionY, columns: [] });
    expect(freeSpot([at(-500, 200)])).toEqual({ positionX: -160, positionY: 200 });
    expect(freeSpot([at(0, 0), at(300, 50)])).toEqual({ positionX: 680, positionY: 0 });
  });
});
