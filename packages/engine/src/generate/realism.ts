import type { Faker } from '@faker-js/faker';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import type { GeneratedData } from './engine';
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
  /** When the row came to be. */
  start?: number;
}

const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** The oldest rows are from about two years ago. */
const HISTORY = 730 * DAY;

/** Rules for the dates of one table, on top of the usual ones. See facts.ts. */
export interface DatePlan {
  /** When each row starts, by its place in the drafts. Undefined leaves it to chance. */
  starts?: (drafts: Draft[]) => Array<number | undefined>;
  /** Nothing starts after this. */
  latest?: number;
  /** How far back rows go. */
  history?: number;
  /** Rows that end do so after this, so that they can still have children. */
  endsAfter?: number;
  /** Column ID → the exact percentage of rows that has a date in it. */
  exact?: Map<string, number>;
  /** Picks a moment, for when some are busier than others. */
  pick?: (from: number, to: number) => number;
  /** Moves a start that chance picked. */
  move?: (start: number, draft: Draft) => number;
}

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

export interface DateColumn {
  column: ColumnDef;
  stage: number;
}

export function dateColumns(table: TableDef): DateColumn[] {
  return table.columns
    .filter((c) => (c.dataType === 'TIMESTAMP' || c.dataType === 'DATE') && !c.fakerProvider && !c.isUnique && !c.isPrimaryKey && !c.isForeignKey)
    .filter((c) => !has(c.name, BIRTH))
    .map((column) => {
      const stage = STAGES.findIndex((s) => has(column.name, s));
      return { column, stage: stage < 0 ? 0 : stage };
    })
    .sort((a, b) => a.stage - b.stage);
}

/** The column that says when a row began. */
export function mainDate(table: TableDef): ColumnDef | undefined {
  return dateColumns(table)[0]?.column;
}

export function arrangeDates(faker: Faker, table: TableDef, drafts: Draft[], now: number, plan: DatePlan = {}): void {
  const dates = dateColumns(table);
  const starts = plan.starts?.(drafts);
  const latest = plan.latest ?? now;
  const history = plan.history ?? HISTORY;
  const exact = new Map([...(plan.exact ?? [])].map(([id, percent]) => {
    const indexes = faker.helpers.shuffle(drafts.map((_, i) => i));
    return [id, new Set(indexes.slice(0, exactCount(drafts.length, percent)))] as const;
  }));
  const between = (from: number, to: number): number => (to <= from ? from : faker.number.int({ min: from, max: to }));

  for (const column of table.columns) {
    if (column.fakerProvider || !has(column.name, BIRTH)) continue;
    for (const { row } of drafts) {
      const value = fitToType(new Date(now - between(18 * 365 * DAY, 80 * 365 * DAY)), column.dataType);
      if (value !== undefined && !column.isUnique) row[column.name] = value;
    }
  }

  drafts.forEach((draft, place) => {
    const { row } = draft;
    const isRoot = draft.from === -Infinity;
    const earliest = isRoot ? latest - history : Math.min(draft.from, latest);
    const planned = starts?.[place];
    // More rows of late than long ago, as for something that grows
    const byChance = (): number => {
      // Without a date of its own, a row comes with its parent, as lines come with an order
      if (dates.length === 0) return earliest;
      const last = isRoot ? latest : Math.max(earliest, Math.min(draft.until, latest));
      if (plan.pick) return plan.pick(earliest, last);
      return isRoot ? Math.round(earliest + history * faker.number.float({ min: 0, max: 1 }) ** 0.7) : between(earliest, last);
    };
    const picked = planned ?? byChance();
    const start = planned === undefined && plan.move ? plan.move(picked, draft) : picked;
    let at = start;
    let last = '';
    let stopped = false;
    let [from, until] = [start, Infinity];

    dates.forEach(({ column, stage }, index) => {
      if (index > 0) at += gap(column.name, last, at);
      const mayBeLater = has(column.name, FUTURE);
      const isRare = has(column.name, RARE);
      const chosen = exact.get(column.id);
      const isEnd = has(column.name, FINAL);
      if (chosen ? !chosen.has(place) : isEnd && plan.endsAfter !== undefined && column.isNullable) {
        row[column.name] = null;
        return;
      }
      if (isEnd && plan.endsAfter !== undefined) at = between(plan.endsAfter, now);
      const canSkip = column.isNullable && !chosen;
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
    draft.start = start;
    draft.from = from;
    draft.until = Math.max(from, until);
  });

  function gap(name: string, before: string, at: number): number {
    if (has(name, /^(due|expir\w*|until)$/)) return faker.helpers.arrayElement([14, 30, 30, 60]) * DAY;
    if (has(name, /^renew\w*$/)) return 365 * DAY;
    if (has(name, /^(end(s|ed)?|finished)$/) && has(before, /^(start(s|ed)?|begin|began)$/)) return between(15 * MINUTE, 90 * MINUTE);
    if (has(name, /^(cancell?ed|updated|modified|changed|last|deleted|removed|closed|archived)$/)) return between(HOUR, Math.max(DAY, now - at));
    return between(HOUR, 3 * DAY);
  }
}

/** The rows that a percentage of them comes to. */
export function exactCount(rows: number, percent: number): number {
  return Math.round((rows * percent) / 100);
}

export interface StatusSteps {
  column: ColumnDef;
  /** The values that a date column stands for, in order. */
  steps: Array<{ value: string; date: string }>;
  before: string[];
  after: string[];
}

/** A status whose values go by the dates of its row: "shipped" once there is a shipped_at. */
export function statusSteps(table: TableDef): StatusSteps[] {
  const dates = dateColumns(table);
  return table.columns.flatMap((column) => {
    if (!column.fakerProvider?.startsWith('list:') || !has(column.name, /^(status|state|stage)$/)) return [];
    const values = [...new Set(listValues(column.fakerProvider))];
    const steps = values.flatMap((value, position) => {
      const date = dates.find((d) => words(d.column.name)[0] === value.toLowerCase());
      return date ? [{ value, position, date: date.column.name }] : [];
    });
    if (steps.length === 0) return [];
    return [{ column, steps, before: values.slice(0, steps[0].position), after: values.slice(steps[steps.length - 1].position + 1) }];
  });
}

/** Makes a status say what the dates say. */
export function matchStatus(faker: Faker, table: TableDef, drafts: Draft[]): void {
  for (const { column, steps, before, after } of statusSteps(table)) {
    for (const { row } of drafts) {
      const reached = steps.filter((s) => row[s.date] !== null);
      const isDone = reached.length === steps.length;
      if (reached.length === 0) row[column.name] = faker.helpers.arrayElement(before.length > 0 ? before : steps.map((s) => s.value));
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
export const TAX_RATE = 0.1;
/** DECIMAL(10,2), and what an INTEGER of cents still holds. */
const MOST = 99_999_999.99;

/** Rounded to what the column stores. Undefined columns take nothing. */
export function put(row: Record<string, unknown>, column: ColumnDef | undefined, value: number): number {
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

type Row = Record<string, unknown>;

/** A table whose total is the sum of the rows of another. */
export interface Bill {
  rows: Row[];
  /** The lines of each row. */
  lines: Row[][];
  columns: Partial<Record<'subtotal' | 'total' | 'discount' | 'tax' | 'shipping', ColumnDef>>;
  line: Partial<Record<'quantity' | 'price' | 'total', ColumnDef>>;
}

export class Ledger {
  private readonly tables: Map<string, TableDef>;

  constructor(
    private readonly sorted: TableDef[],
    private readonly relationships: RelationshipDef[],
    private readonly data: GeneratedData,
    private readonly drafts: Map<string, Draft[]>,
  ) {
    this.tables = new Map(sorted.map((t) => [t.id, t]));
  }

  billOf(table: TableDef): Bill | undefined {
    const found = billColumns(table, this.childrenOf(table).map((c) => c.table));
    if (!found) return undefined;
    const rows = this.data.get(table.id) ?? [];
    const { columnId } = this.childrenOf(table).find((c) => c.table === found.lineTable)!;
    return { rows, lines: this.rowsByParent(found.lineTable, columnId, rows.length), columns: found.columns, line: found.line };
  }

  /** Totals over lines. Children first, so that a total of totals is right too. */
  addUp(faker: Faker): void {
    for (const table of [...this.sorted].reverse()) {
      const bill = this.billOf(table);
      bill?.rows.forEach((row, i) => {
        const net = netOf(bill, i);
        put(row, bill.columns.discount, faker.helpers.arrayElement([0, 0, 0, net * 0.1]));
        put(row, bill.columns.shipping, net === 0 ? 0 : faker.helpers.arrayElement([0, 4.99, 9.99]));
        settle(bill, i);
      });
    }
  }

  /** Payments that cover what they pay for. */
  pay(): void {
    for (const table of this.sorted) {
      const total = named(table, TOTAL);
      if (!total) continue;
      const rows = this.data.get(table.id) ?? [];
      for (const child of this.childrenOf(table)) {
        const amount = paymentAmount(child.table);
        if (!amount) continue;
        this.rowsByParent(child.table, child.columnId, rows.length).forEach((payments, i) => {
          let left = Number(rows[i][total.name] ?? 0);
          payments.forEach((payment, n) => {
            left -= put(payment, amount, n === payments.length - 1 ? left : left / 2);
          });
        });
      }
    }
  }

  private childrenOf(parent: TableDef): Array<{ table: TableDef; columnId: string }> {
    return this.relationships.flatMap((r) => {
      const table = this.tables.get(r.sourceTableId);
      return r.targetTableId === parent.id && table && table !== parent ? [{ table, columnId: r.sourceColumnId }] : [];
    });
  }

  private rowsByParent(table: TableDef, columnId: string, parents: number): Row[][] {
    const groups = Array.from({ length: parents }, () => [] as Row[]);
    for (const d of this.drafts.get(table.id) ?? []) groups[d.parents.get(columnId) ?? -1]?.push(d.row);
    return groups;
  }
}

/** Finds the total of a table and the lines it adds up, if it has both. */
export function billColumns(table: TableDef, children: TableDef[]): (Pick<Bill, 'columns' | 'line'> & { lineTable: TableDef }) | undefined {
  const subtotal = named(table, SUBTOTAL);
  const total = named(table, TOTAL) ?? named(table, /^amount(_due)?$/);
  if (!subtotal && !total) return undefined;
  for (const lineTable of children) {
    const line = { quantity: named(lineTable, QUANTITY), price: named(lineTable, PRICE), total: named(lineTable, LINE_TOTAL) };
    if (!(line.quantity && line.price) && !(line.total && has(lineTable.name, LINE_TABLE))) continue;
    return { lineTable, line, columns: { subtotal, total, discount: named(table, DISCOUNT), tax: named(table, TAX), shipping: named(table, SHIPPING) } };
  }
  return undefined;
}

/** The amount of a table of payments. */
export function paymentAmount(table: TableDef): ColumnDef | undefined {
  return has(table.name, PAYMENT_TABLE) ? named(table, /^(amount|total)(_paid)?$/) : undefined;
}

export function lineColumns(table: TableDef): Bill['line'] {
  const quantity = named(table, QUANTITY);
  const price = named(table, PRICE);
  return quantity && price ? { quantity, price, total: named(table, LINE_TOTAL) } : {};
}

const number = (row: Row, c: ColumnDef | undefined): number => (c ? Number(row[c.name] ?? 0) : 0);

function netOf({ line, lines }: Bill, i: number): number {
  return lines[i].reduce((sum, l) => sum + (line.total ? number(l, line.total) : number(l, line.quantity) * number(l, line.price)), 0);
}

/** Works out a row's subtotal, tax and total from its lines, its discount and its shipping. */
export function settle(bill: Bill, i: number): void {
  const row = bill.rows[i];
  const { subtotal, total, discount, tax, shipping } = bill.columns;
  const sum = netOf(bill, i);
  // Without a column of its own, a subtotal still counts towards the total
  const net = subtotal ? put(row, subtotal, sum) : sum;
  const taxable = net - number(row, discount);
  put(row, total, taxable + put(row, tax, taxable * TAX_RATE) + number(row, shipping));
}
