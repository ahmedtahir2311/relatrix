import type { Faker } from '@faker-js/faker';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import type { GeneratedData } from './engine';
import { fitToType } from './fit-to-type';
import type { Draft } from './realism';

// Rules a column can have in place of a provider, for what its name can't say.
// They need realistic rows. See docs/guides/column-rules.md.
//
//   via:order_id         a foreign key: the same one that the order has
//   within:customer_id   a foreign key: only to rows of the same customer
//   match:name:Free=0,Pro=4900   goes by the value of another column. *=1 for the rest
//   sum:orders.total     adds up a column of the rows that point here
//   avg:orders.total     their average
//   count:orders         how many there are

const LINK_RULE = /^(via|within):(\w+)$/;
const MATCH_RULE = /^match:(\w+):(.+)$/;
const TOTAL_RULE = /^(?:(sum|avg):(\w+)\.(\w+)|count:(\w+))$/;

export interface Picks {
  table: TableDef;
  /** For each row, the place of its parent. -1 for none. */
  picks: number[];
}

interface Context {
  faker: Faker;
  relationships: RelationshipDef[];
  drafts: Map<string, Draft[]>;
  /** Foreign keys that a fact has decided about. */
  isTaken: (columnId: string) => boolean;
}

/** Changes the parents of rows so that they agree with each other. */
export function alignParents(table: TableDef, picked: Map<string, Picks>, { faker, relationships, drafts, isTaken }: Context): void {
  const linksOf = (t: TableDef): RelationshipDef[] => relationships.filter((r) => r.sourceTableId === t.id && r.targetTableId !== t.id);
  const nameOf = (t: TableDef, columnId: string): string | undefined => t.columns.find((c) => c.id === columnId)?.name;
  const grandparent = (p: Picks, place: number, link: RelationshipDef): number => drafts.get(p.table.id)?.[place]?.parents.get(link.sourceColumnId) ?? -1;
  const done = new Set<string>();

  const align = (column: ColumnDef): void => {
    if (done.has(column.id)) return;
    done.add(column.id);
    const [, rule, name] = LINK_RULE.exec(column.fakerProvider ?? '') ?? [];
    const other = table.columns.find((c) => c.name === name);
    const own = picked.get(column.id);
    const guide = other && picked.get(other.id);
    if (!own || !guide || isTaken(column.id)) return;
    // What it goes by may have a rule of its own
    align(other);
    const set = (row: number, place: number): void => {
      if (place >= 0 || column.isNullable) own.picks[row] = place;
    };

    if (rule === 'via') {
      const links = linksOf(guide.table).filter((r) => r.targetTableId === own.table.id);
      const link = links.find((r) => nameOf(guide.table, r.sourceColumnId) === column.name) ?? links[0];
      if (link) guide.picks.forEach((place, row) => set(row, place < 0 ? -1 : grandparent(guide, place, link)));
      return;
    }

    const candidates = linksOf(own.table);
    // Either the candidates point at the guide, or both point at the same table
    let mine = candidates.find((r) => r.targetTableId === guide.table.id);
    let theirs: RelationshipDef | undefined;
    if (!mine) {
      const pairs = candidates.flatMap((a) => linksOf(guide.table).filter((b) => b.targetTableId === a.targetTableId).map((b) => [a, b] as const));
      [mine, theirs] = pairs.find(([a, b]) => nameOf(own.table, a.sourceColumnId) === nameOf(guide.table, b.sourceColumnId)) ?? pairs[0] ?? [];
    }
    if (!mine) return;
    const groups = new Map<number, number[]>();
    for (let place = 0; place < (drafts.get(own.table.id)?.length ?? 0); place++) {
      const key = grandparent(own, place, mine);
      const group = groups.get(key);
      if (group) group.push(place);
      else groups.set(key, [place]);
    }
    guide.picks.forEach((place, row) => {
      const key = place >= 0 && theirs ? grandparent(guide, place, theirs) : place;
      const group = key < 0 ? undefined : groups.get(key);
      set(row, group ? faker.helpers.arrayElement(group) : -1);
    });
  };
  table.columns.forEach(align);
}

/** Fills the columns that go by another one of their row. */
export function matchColumns(table: TableDef, rows: Array<Record<string, unknown>>): void {
  for (const column of table.columns) {
    const [, other, list] = MATCH_RULE.exec(column.fakerProvider ?? '') ?? [];
    if (!other) continue;
    const values = new Map(list.split(',').map((pair): [string, string] => {
      const at = pair.indexOf('=');
      return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
    }));
    for (const row of rows) {
      const value = fitToType(values.get(String(row[other])) ?? values.get('*'), column.dataType);
      if (value !== undefined) row[column.name] = value;
      else if (column.isNullable) row[column.name] = null;
    }
  }
}

/** Fills the columns that add up other tables. Children first, so that a total of totals is right. */
export function addUpChildren(sorted: TableDef[], relationships: RelationshipDef[], data: GeneratedData): void {
  for (const table of [...sorted].reverse()) {
    for (const column of table.columns) {
      const [, kind = 'count', from, field, counted] = TOTAL_RULE.exec(column.fakerProvider ?? '') ?? [];
      const child = sorted.find((t) => t.name === (from ?? counted));
      const link = child && relationships.find((r) => r.sourceTableId === child.id && r.targetTableId === table.id);
      const key = link && child.columns.find((c) => c.id === link.sourceColumnId);
      const target = link && table.columns.find((c) => c.id === link.targetColumnId);
      if (!child || !key || !target) continue;
      const sums = new Map<unknown, { sum: number; count: number }>();
      for (const row of data.get(child.id) ?? []) {
        const total = sums.get(row[key.name]) ?? { sum: 0, count: 0 };
        total.sum += field ? Number(row[field] ?? 0) : 0;
        total.count++;
        sums.set(row[key.name], total);
      }
      for (const row of data.get(table.id) ?? []) {
        const { sum, count } = sums.get(row[target.name]) ?? { sum: 0, count: 0 };
        const value = kind === 'count' ? count : kind === 'avg' ? sum / Math.max(count, 1) : sum;
        row[column.name] = column.dataType === 'DECIMAL' ? Math.round(value * 100) / 100 : Math.round(value);
      }
    }
  }
}
