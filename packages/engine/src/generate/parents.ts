import { MANY_CHILDREN, MAX_ROWS_PER_TABLE } from '@relatrix/contracts';
import type { Faker } from '@faker-js/faker';
import type { RelationshipDef, TableDef } from '../types';

/** How many children one parent row can have. */
export interface Limits {
  min: number;
  max: number;
}

export function limitsOf(rel: RelationshipDef, child: TableDef, realistic: boolean): Limits {
  const column = child.columns.find((c) => c.id === rel.sourceColumnId);
  const isWholeKey = !!column?.isPrimaryKey && child.columns.filter((c) => c.isPrimaryKey).length === 1;
  const min = realistic ? (rel.minCardinality ?? 0) : 0;
  if (rel.relationshipType === 'ONE_TO_ONE' || column?.isUnique || isWholeKey) return { min: Math.min(min, 1), max: 1 };
  if (!realistic) return { min: 0, max: Infinity };
  // "Many" with a maximum of one is what the API saves when nobody chose: no
  // limit. Neither is the highest that can be chosen
  const chosen = rel.maxCardinality ?? 1;
  const max = chosen > 1 && chosen < MANY_CHILDREN ? chosen : Infinity;
  return { min: Math.min(min, max), max };
}

/** The foreign keys to tables that get their rows before this one. */
export function linksToEarlier(table: TableDef, isEarlier: (tableId: string) => boolean, relationships: RelationshipDef[]): RelationshipDef[] {
  const taken = new Set<string>();
  return relationships.filter((r) => {
    if (r.sourceTableId !== table.id || r.targetTableId === table.id || !isEarlier(r.targetTableId) || taken.has(r.sourceColumnId)) return false;
    taken.add(r.sourceColumnId);
    return table.columns.some((c) => c.id === r.sourceColumnId);
  });
}

/** The links that together are the primary key, as in a table that joins two others. */
export function keyLinks(table: TableDef, links: RelationshipDef[]): RelationshipDef[] {
  const key = table.columns.filter((c) => c.isPrimaryKey);
  const inKey = links.filter((l) => key.some((c) => c.id === l.sourceColumnId));
  return key.length > 1 && inKey.length === key.length ? inKey : [];
}

/**
 * Row counts the relationships allow. A child table grows when every parent
 * needs a child, and shrinks when its parents can't have that many.
 */
export function planRowCounts(
  sorted: TableDef[],
  relationships: RelationshipDef[],
  requested: (tableId: string) => number,
  realistic: boolean,
): { counts: Record<string, number>; warnings: string[] } {
  const counts: Record<string, number> = {};
  const warnings: string[] = [];
  const names = new Map(sorted.map((t) => [t.id, t.displayName]));

  for (const table of sorted) {
    const asked = requested(table.id);
    const links = linksToEarlier(table, (id) => id in counts, relationships);
    let count = asked;
    let reason = '';

    // A table that was given no rows is left out on purpose
    for (const link of asked > 0 ? links : []) {
      const least = Math.min(counts[link.targetTableId] * limitsOf(link, table, realistic).min, MAX_ROWS_PER_TABLE);
      if (count < least) {
        count = least;
        reason = `every row of ${names.get(link.targetTableId)} needs at least ${limitsOf(link, table, realistic).min}`;
      }
    }
    for (const link of links) {
      const { max } = limitsOf(link, table, realistic);
      const parents = counts[link.targetTableId];
      const isRequired = table.columns.some((c) => c.id === link.sourceColumnId && (!c.isNullable || c.isPrimaryKey));
      if (!isRequired || (parents === 0 && !realistic)) continue;
      const most = parents === 0 ? 0 : parents * max;
      if (count > most) {
        count = most;
        reason = parents === 0 ? `${names.get(link.targetTableId)} has no rows` : `a row of ${names.get(link.targetTableId)} can have at most ${max}`;
      }
    }
    const key = keyLinks(table, links);
    if (key.length > 0) {
      const pairs = key.reduce((n, l) => n * counts[l.targetTableId], 1);
      if (pairs > 0 && count > pairs) {
        count = pairs;
        reason = 'each combination can be there only once';
      }
    }

    counts[table.id] = count;
    if (count !== asked) warnings.push(`${table.displayName}: ${count} rows instead of ${asked}, because ${reason}.`);
  }
  return { counts, warnings };
}

/** For each child, the index of its parent. -1 when no parent has room. */
export function pickParents(faker: Faker, children: number, parents: number, { min, max }: Limits, uneven: boolean): number[] {
  if (parents === 0) return Array<number>(children).fill(-1);
  const picks: number[] = [];
  const used = new Array<number>(parents).fill(0);
  let free: Places | undefined;
  const give = (parent: number): void => {
    picks.push(parent);
    if (++used[parent] === max) free?.take(parent);
  };

  for (let round = 0; round < min; round++) {
    // When there are too few children for everyone, chance decides who gets one
    for (const p of picks.length + parents > children ? faker.helpers.shuffle([...used.keys()]) : used.keys()) {
      if (picks.length < children) give(p);
    }
  }

  // The first few of a shuffled list get most of the children, as customers do
  const order = faker.helpers.shuffle([...used.keys()]);
  const upTo: number[] = [];
  let sum = 0;
  for (let i = 0; i < parents; i++) upTo.push((sum += uneven ? 1 / (i + 1) ** 1.1 : 1));

  while (picks.length < children) {
    let parent = -1;
    for (let attempt = 0; attempt < 8 && parent < 0; attempt++) {
      const candidate = order[firstAtLeast(upTo, faker.number.float({ min: 0, max: sum }))];
      if (used[candidate] < max) parent = candidate;
    }
    if (parent < 0) {
      free ??= new Places(order, (p) => used[p] < max);
      if (free.size === 0) break;
      parent = free.at(free.size > 1 ? faker.number.int({ max: free.size - 1 }) : 0);
    }
    give(parent);
  }

  const mixed = faker.helpers.shuffle(picks);
  while (mixed.length < children) mixed.push(-1);
  return mixed;
}

/**
 * The parents that have room, in order. Finding the n-th and taking one out are
 * both quick, however many there are (a Fenwick tree).
 */
class Places {
  size = 0;
  private readonly sums: number[];
  private readonly position: number[];

  constructor(private readonly order: number[], hasRoom: (parent: number) => boolean) {
    this.sums = new Array<number>(order.length + 1).fill(0);
    this.position = new Array<number>(order.length);
    order.forEach((parent, i) => {
      this.position[parent] = i + 1;
      if (hasRoom(parent)) this.add(i + 1, 1);
    });
  }

  at(n: number): number {
    let found = 0;
    for (let step = 1 << Math.floor(Math.log2(this.order.length)); step > 0; step >>= 1) {
      if (found + step < this.sums.length && this.sums[found + step] <= n) {
        found += step;
        n -= this.sums[found];
      }
    }
    return this.order[found];
  }

  take(parent: number): void {
    this.add(this.position[parent], -1);
  }

  private add(position: number, by: number): void {
    this.size += by;
    for (let i = position; i < this.sums.length; i += i & -i) this.sums[i] += by;
  }
}

function firstAtLeast(sorted: number[], value: number): number {
  let [low, high] = [0, sorted.length - 1];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Rearranges the picks so that no combination comes twice. `sizes` are the parent counts. */
export function makePairsUnique(faker: Faker, picks: number[][], sizes: number[]): void {
  const rows = picks[0].length;
  const key = (i: number, last?: number): string => picks.map((p, k) => (k === picks.length - 1 && last !== undefined ? last : p[i])).join();
  const lastPicks = picks[picks.length - 1];
  const seen = new Map<string, number>();
  const count = (k: string, by: number): void => void seen.set(k, (seen.get(k) ?? 0) + by);
  for (let i = 0; i < rows; i++) count(key(i), 1);

  for (let i = 0; i < rows; i++) {
    if (seen.get(key(i)) === 1) continue;
    // Trading with another row keeps everyone's number of children
    let solved = false;
    for (let attempt = 0; attempt < 50 && !solved; attempt++) {
      const j = faker.number.int({ min: 0, max: rows - 1 });
      const [a, b] = [key(i, lastPicks[j]), key(j, lastPicks[i])];
      if (a === b || seen.get(a) || seen.get(b)) continue;
      for (const k of [key(i), key(j)]) count(k, -1);
      [lastPicks[i], lastPicks[j]] = [lastPicks[j], lastPicks[i]];
      for (const k of [a, b]) count(k, 1);
      solved = true;
    }
    if (solved) continue;

    // Close to every combination is taken: take the first that is free
    count(key(i), -1);
    const free = firstFree(sizes, (combination) => !seen.get(combination.join()));
    if (free) free.forEach((p, k) => (picks[k][i] = p));
    count(key(i), 1);
  }
}

function firstFree(sizes: number[], isFree: (combination: number[]) => boolean): number[] | undefined {
  const total = sizes.reduce((a, b) => a * b, 1);
  for (let n = 0; n < total; n++) {
    let rest = n;
    const combination = sizes.map((size) => {
      const part = rest % size;
      rest = Math.floor(rest / size);
      return part;
    });
    if (isFree(combination)) return combination;
  }
  return undefined;
}
