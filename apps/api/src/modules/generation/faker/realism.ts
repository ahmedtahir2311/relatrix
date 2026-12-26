import type { Faker } from '@faker-js/faker';
import type { ColumnDef, GeneratedData, RelationshipDef, TableDef } from './faker.engine';
import { fitToType } from './fit-to-type';

// Makes rows agree with each other, going by the names of columns: dates come
// in the order things happen, and totals are the sum of what they total.
// A column with a provider the user chose is never changed.

/** A generated row, and where its parents are in their tables. */
export interface Draft {
  row: Record<string, unknown>;
  /** By the ID of the foreign key column. -1 for none. */
  parents: Map<string, number>;
  /** From when on it can have children, and until when. */
  from: number;
  until: number;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** The oldest rows are from about two years ago. */
const HISTORY = 730 * DAY;

/** placedAt, placed_at → placed, at */
function words(name: string): string[] {
  return name.replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase().split(/[_\s]+/).filter(Boolean);
}

const has = (name: string, pattern: RegExp): boolean => words(name).some((w) => pattern.test(w));

// ── Dates ────────────────────────────────────────────────────────────────────

const BIRTH = /^(birth\w*|dob|born)$/;
/** What happens first, second, ... in the life of a row. */
const STAGES = [
  /^(creat\w*|regist\w*|signed|signup|join\w*|hired|enroll?ed|enroll?ment|placed|order(ed)?|book(ed|ing)|request\w*|issued?|submitted|opened|purchased?|sent|invoiced?|added)$/,
  /^(approved|confirmed|published|activated|verified|start(s|ed)?|begin|began|paid|payment|graded|scheduled)$/,
  /^(packed|ship(ped|ping|ment)?|dispatched|processed)$/,
  /^(deliver(ed|y)|end(s|ed)?|finished|completed|closed|resolved|cancell?ed|due|expir\w*|return(ed)?|refunded|archived|renew\w*|until)$/,
  /^(updated|modified|changed|last|deleted|removed)$/,
];
const FUTURE = /^(due|expir\w*|renew\w*|until|scheduled)$/;
/** Most rows never get there. */
const RARE = /^(cancell?ed|return(ed)?|refunded|archived|deleted|removed)$/;
/** Nothing new happens to a row after this. */
const FINAL = /^(cancell?ed|end(s|ed)?|closed|deleted|removed)$/;

interface DateColumn {
  column: ColumnDef;
  stage: number;
}

function dateColumns(table: TableDef): DateColumn[] {
  return table.columns
    .filter((c) => (c.dataType === 'TIMESTAMP' || c.dataType === 'DATE') && !c.fakerProvider && !c.isUnique && !c.isPrimaryKey && !c.isForeignKey)
    .filter((c) => !has(c.name, BIRTH))
    .map((column) => {
      const stage = STAGES.findIndex((s) => has(column.name, s));
      return { column, stage: stage < 0 ? 0 : stage };
    })
    .sort((a, b) => a.stage - b.stage);
}

export function arrangeDates(faker: Faker, table: TableDef, drafts: Draft[], now: number): void {
  const dates = dateColumns(table);
  const between = (from: number, to: number): number => (to <= from ? from : faker.number.int({ min: from, max: to }));

  for (const column of table.columns) {
    if (column.fakerProvider || !has(column.name, BIRTH)) continue;
    for (const { row } of drafts) {
      const value = fitToType(new Date(now - between(18 * 365 * DAY, 80 * 365 * DAY)), column.dataType);
      if (value !== undefined && !column.isUnique) row[column.name] = value;
    }
  }

  for (const draft of drafts) {
    const { row } = draft;
    const isRoot = draft.from === -Infinity;
    const earliest = isRoot ? now - HISTORY : Math.min(draft.from, now);
    // More rows of late than long ago, as for something that grows
    const start = isRoot ? Math.round(earliest + HISTORY * faker.number.float({ min: 0, max: 1 }) ** 0.7) : between(earliest, Math.max(earliest, Math.min(draft.until, now)));
    let at = start;
    let last = '';
    let stopped = false;
    let [from, until] = [start, Infinity];

    dates.forEach(({ column, stage }, index) => {
      if (index > 0) at += gap(column.name, last, at);
      const mayBeLater = has(column.name, FUTURE);
      const isRare = has(column.name, RARE);
      const canSkip = column.isNullable;
      const skip = canSkip && index > 0 && ((stopped && !mayBeLater && stage < 4) || (at > now && !mayBeLater) || (isRare && faker.number.float({ min: 0, max: 1 }) > 0.15));
      if (skip) {
        // What has not been shipped has not been delivered. Not being cancelled holds up nothing.
        if (!isRare) stopped = true;
        row[column.name] = null;
        return;
      }
      if (!mayBeLater) at = Math.min(at, now);
      row[column.name] = fitToType(new Date(at), column.dataType);
      last = column.name;
      if (stage <= 1 && !mayBeLater) from = Math.max(from, at);
      if (!mayBeLater && has(column.name, FINAL)) until = Math.min(until, at);
      // A date to come says nothing about what happens after it
      if (mayBeLater) at = from;
    });
    draft.from = from;
    draft.until = Math.max(from, until);
  }

  function gap(name: string, before: string, at: number): number {
    if (has(name, /^(due|expir\w*|until)$/)) return faker.helpers.arrayElement([14, 30, 30, 60]) * DAY;
    if (has(name, /^renew\w*$/)) return 365 * DAY;
    if (has(name, /^(end(s|ed)?|finished)$/) && has(before, /^(start(s|ed)?|begin|began)$/)) return between(15 * MINUTE, 90 * MINUTE);
    if (has(name, /^(cancell?ed|updated|modified|changed|last|deleted|removed|closed|archived)$/)) return between(HOUR, Math.max(DAY, now - at));
    return between(HOUR, 3 * DAY);
  }
}

/** Makes a status say what the dates say: "shipped" once there is a shipped_at. */
export function matchStatus(faker: Faker, table: TableDef, drafts: Draft[]): void {
  const dates = dateColumns(table);
  for (const column of table.columns) {
    if (!column.fakerProvider?.startsWith('list:') || !has(column.name, /^(status|state|stage)$/)) continue;
    const values = [...new Set(listValues(column.fakerProvider))];
    const steps = values.flatMap((value, position) => {
      const date = dates.find((d) => words(d.column.name)[0] === value.toLowerCase());
      return date ? [{ value, position, name: date.column.name }] : [];
    });
    if (steps.length === 0) continue;
    const before = values.slice(0, steps[0].position);
    const after = values.slice(steps[steps.length - 1].position + 1);

    for (const { row } of drafts) {
      const reached = steps.filter((s) => row[s.name] !== null);
      const isDone = reached.length === steps.length;
      if (reached.length === 0) row[column.name] = faker.helpers.arrayElement(before.length > 0 ? before : values);
      else if (isDone && after.length > 0 && faker.number.float({ min: 0, max: 1 }) < 0.08) row[column.name] = faker.helpers.arrayElement(after);
      else row[column.name] = reached[reached.length - 1].value;
    }
  }
}

export function listValues(provider: string): string[] {
  return provider.slice('list:'.length).split(',').map((v) => v.trim()).filter(Boolean);
}

// ── Money ────────────────────────────────────────────────────────────────────

const isNumber = (c: ColumnDef): boolean => ['DECIMAL', 'INTEGER', 'BIGINT'].includes(c.dataType) && !c.isForeignKey && !c.isPrimaryKey && !c.isUnique;
const named = (table: TableDef, pattern: RegExp): ColumnDef | undefined =>
  table.columns.find((c) => isNumber(c) && pattern.test(words(c.name).join('_')));

const QUANTITY = /^(quantity|qty|units)$/;
const PRICE = /^((unit|item|list|base|sale|sales)_)?price$/;
const LINE_TOTAL = /^((line|item)_)?(total|amount|subtotal)(_(price|amount))?$/;
const LINE_TABLE = /^(items?|lines?|details?|entry|entries|positions?)$/;
const PAYMENT_TABLE = /^(payments?|transactions?|charges?)$/;
const SUBTOTAL = /^(sub_?total|net(_(total|amount))?)$/;
const TOTAL = /^((grand|order|invoice|cart)_)?total(_(price|amount|due|cost))?$/;
const TAX = /^(sales_)?(tax|vat)(_(amount|total))?$/;
const SHIPPING = /^(shipping|delivery|postage)(_(cost|fee|amount|price|total))?$/;
const DISCOUNT = /^discount(_(amount|total))?$/;
const TAX_RATE = 0.1;
/** DECIMAL(10,2), and what an INTEGER of cents still holds. */
const MOST = 99_999_999.99;

/** Rounded to what the column stores. Undefined columns take nothing. */
function put(row: Record<string, unknown>, column: ColumnDef | undefined, value: number): number {
  if (!column) return 0;
  // The user chose where its values come from, so they count as they are
  if (column.fakerProvider) return Number(row[column.name] ?? 0);
  const amount = Math.min(value, MOST);
  const rounded = column.dataType === 'DECIMAL' ? Math.round(amount * 100) / 100 : Math.round(amount);
  row[column.name] = rounded;
  return rounded;
}

/** Lines of an order: a price from the product, a believable quantity, and their product. */
export function arrangeLines(
  faker: Faker,
  table: TableDef,
  drafts: Draft[],
  parentsOf: Array<{ columnId: string; table: TableDef; rows: Array<Record<string, unknown>> }>,
): void {
  const price = named(table, PRICE);
  if (!price) return;
  const source = parentsOf
    .map((p) => ({ ...p, price: named(p.table, PRICE) }))
    .find((p) => p.price !== undefined);
  const quantity = named(table, QUANTITY);
  const total = quantity && named(table, LINE_TOTAL);

  for (const { row, parents } of drafts) {
    // Nobody pays for the free plan
    if (Object.values(row).some((v) => typeof v === 'string' && v.toLowerCase() === 'free')) put(row, price, 0);
    const original = source?.rows[parents.get(source.columnId) ?? -1]?.[source.price!.name];
    if (original !== undefined && original !== null) put(row, price, Number(original));
    if (!quantity) continue;
    const count = put(row, quantity, faker.helpers.arrayElement([1, 1, 1, 1, 2, 2, 3, 4, 5, 10]));
    put(row, total, count * Number(row[price.name] ?? 0));
  }
}

/** Once every table has its rows: totals over lines, and payments that cover them. */
export function addUp(
  faker: Faker,
  sorted: TableDef[],
  relationships: RelationshipDef[],
  data: GeneratedData,
  drafts: Map<string, Draft[]>,
): void {
  const tables = new Map(sorted.map((t) => [t.id, t]));
  const childrenOf = (parent: TableDef): Array<{ table: TableDef; columnId: string }> =>
    relationships.flatMap((r) => {
      const table = tables.get(r.sourceTableId);
      return r.targetTableId === parent.id && table && table !== parent ? [{ table, columnId: r.sourceColumnId }] : [];
    });
  const rowsByParent = (table: TableDef, columnId: string, parents: number): Array<Array<Record<string, unknown>>> => {
    const groups = Array.from({ length: parents }, () => [] as Array<Record<string, unknown>>);
    for (const d of drafts.get(table.id) ?? []) groups[d.parents.get(columnId) ?? -1]?.push(d.row);
    return groups;
  };

  // Children first, so that a total of totals is right too
  for (const table of [...sorted].reverse()) {
    const rows = data.get(table.id) ?? [];
    const lines = childrenOf(table)
      .map((c) => ({ ...c, value: lineValue(c.table) }))
      .find((c) => c.value !== undefined);
    const subtotal = named(table, SUBTOTAL);
    const total = named(table, TOTAL) ?? named(table, /^amount(_due)?$/);
    if (lines && (subtotal || total)) {
      const groups = rowsByParent(lines.table, lines.columnId, rows.length);
      rows.forEach((row, i) => {
        const sum = groups[i].reduce((n, line) => n + lines.value!(line), 0);
        // Without a column of its own, a subtotal still counts towards the total
        const net = subtotal ? put(row, subtotal, sum) : sum;
        const discount = put(row, named(table, DISCOUNT), faker.helpers.arrayElement([0, 0, 0, net * 0.1]));
        const tax = put(row, named(table, TAX), (net - discount) * TAX_RATE);
        const shipping = put(row, named(table, SHIPPING), net === 0 ? 0 : faker.helpers.arrayElement([0, 4.99, 9.99]));
        put(row, total, net - discount + tax + shipping);
      });
    }
  }

  for (const table of sorted) {
    const total = named(table, TOTAL);
    if (!total) continue;
    const rows = data.get(table.id) ?? [];
    for (const child of childrenOf(table)) {
      const amount = has(child.table.name, PAYMENT_TABLE) ? named(child.table, /^(amount|total)(_paid)?$/) : undefined;
      if (!amount) continue;
      rowsByParent(child.table, child.columnId, rows.length).forEach((payments, i) => {
        let left = Number(rows[i][total.name] ?? 0);
        payments.forEach((payment, n) => {
          left -= put(payment, amount, n === payments.length - 1 ? left : left / 2);
        });
      });
    }
  }
}

/** What one row of a table of lines is worth, if that is what the table holds. */
function lineValue(table: TableDef): ((row: Record<string, unknown>) => number) | undefined {
  const [quantity, price, total] = [named(table, QUANTITY), named(table, PRICE), named(table, LINE_TOTAL)];
  const number = (row: Record<string, unknown>, c: ColumnDef): number => Number(row[c.name] ?? 0);
  if (!(quantity && price) && !(total && has(table.name, LINE_TABLE))) return undefined;
  if (total) return (row) => number(row, total);
  return (row) => number(row, quantity!) * number(row, price!);
}
