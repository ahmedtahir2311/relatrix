// Real output of Relatrix, saved so that the public pages need no API.

/**
 * The answer key of a small shop: 12 customers, 48 orders, seed 42, made for
 * 27 December 2026 with "orders.total grows 8% a month for 8 months".
 */
export const GROWTH: Array<[month: string, total: number]> = [
  ["April", 8470.79],
  ["May", 9148.45],
  ["June", 9880.33],
  ["July", 10670.75],
  ["August", 11524.41],
  ["September", 12446.36],
  ["October", 13442.07],
  ["November", 14517.44],
];

/** A step of a database change, in milliseconds from the start. `blocks` when others have to wait for it. */
export interface Step {
  name: string;
  from: number;
  to: number;
  blocks: boolean;
}

/**
 * A rehearsal in the Lab: a second link from orders to customers, on a copy of
 * the shop with 1,500,000 rows. The middle one of three runs, in milliseconds.
 */
export const REHEARSAL = {
  rows: 1_500_000,
  /** Where the time axis ends. */
  length: 107,
  direct: {
    longestWait: 95,
    // One transaction, so its first lock holds until the end
    steps: [
      { name: "Add the column", from: 0, to: 1.4, blocks: true },
      { name: "Build its index", from: 1.4, to: 71, blocks: true },
      { name: "Check every link", from: 71, to: 95, blocks: true },
    ] satisfies Step[],
  },
  safer: {
    longestWait: 3,
    steps: [
      { name: "Add the column", from: 0, to: 1.3, blocks: true },
      { name: "Build its index", from: 1.3, to: 79, blocks: false },
      { name: "Add the link", from: 79, to: 80, blocks: true },
      { name: "Check every link", from: 80, to: 107, blocks: false },
    ] satisfies Step[],
  },
};
