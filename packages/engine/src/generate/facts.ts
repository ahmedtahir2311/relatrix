import type { Answer, DbDialect, Fact } from '@relatrix/contracts';
import type { Faker } from '@faker-js/faker';
import type { ColumnDef, Design, RelationshipDef, TableDef } from '../types';
import { quoteIdent, type GeneratedData } from './engine';
import { keyLinks, limitsOf, type Limits } from './parents';
import { DAY, HOUR, billColumns, exactCount, lineColumns, mainDate, paymentAmount, put, settle, type Bill, type DatePlan, type Draft, type Ledger } from './realism';

type Row = Record<string, unknown>;
type FactOf<T extends Fact['type']> = Extract<Fact, { type: T }>;

/** A fact the user asked for that can't be true of these tables. The message is for them. */
export class FactError extends Error {}

interface Parent extends Pick<Draft, 'from' | 'until'> {
  value: unknown;
  /** How many parents there are. */
  count: number;
}

/**
 * Makes facts true while rows are made, and writes the answer key afterwards.
 * The engine asks it at each step where a fact has a say.
 */
export class FactPlan {
  private readonly tables: Map<string, TableDef>;
  /** The day the rows are made for. */
  private readonly now: number;
  /** Per growth fact, how many rows each month gets. */
  private readonly monthCounts = new Map<Fact, number[]>();
  private readonly targets = new Map<Fact, number[]>();
  private missingDay = new Map<Fact, number>();

  constructor(
    private readonly design: Design,
    private readonly facts: Fact[],
    private readonly counts: Record<string, number>,
    today: Date,
  ) {
    this.now = Math.floor(today.getTime() / DAY) * DAY;
    this.tables = new Map(design.tables.map((t) => [t.id, t]));
    this.check();
  }

  // ── Can it be done? ────────────────────────────────────────────────────────

  private check(): void {
    const dated: string[] = [];
    const lefts = new Set<string>();
    for (const fact of this.facts) {
      const { table } = this.place(fact);
      const rows = this.counts[table.id] ?? 0;
      const name = table.displayName;
      const setsDates = fact.type === 'growth' || fact.type === 'missing_day' || fact.type === 'burst';
      if (setsDates) {
        const date = mainDate(table);
        if (!date) throw new FactError(`${name} has no date column that says when a row began, such as created_at.`);
        if (date.dataType !== 'TIMESTAMP' && fact.type === 'burst') throw new FactError(`${name}.${date.name} has no time of day, so rows can't be within one hour.`);
        if (dated.includes(table.id)) throw new FactError(`${name} already has a fact about its dates. Choose one for each table.`);
        dated.push(table.id);
      }

      switch (fact.type) {
        case 'growth': {
          if (rows < fact.months) throw new FactError(`${name} needs at least ${fact.months} rows, one for each month.`);
          if (fact.amountColumnId) this.checkAmount(table, fact.amountColumnId);
          break;
        }
        case 'share': {
          const column = this.column(table, fact.columnId);
          if (!column.isNullable || !['TIMESTAMP', 'DATE'].includes(column.dataType) || column.isForeignKey || column.isUnique || column.fakerProvider) {
            throw new FactError(`${name}.${column.name} has to be a date that may be empty, without fake data of its own.`);
          }
          if (lefts.has(column.id)) throw new FactError(`${name}.${column.name} has two facts. Remove one.`);
          lefts.add(column.id);
          break;
        }
        case 'top':
        case 'burst': {
          const link = this.link(fact.linkColumnId);
          if (lefts.has(link.sourceColumnId)) throw new FactError(`${name}.${this.column(table, link.sourceColumnId).name} has two facts. Remove one.`);
          lefts.add(link.sourceColumnId);
          const parent = this.tables.get(link.targetTableId)!;
          const parents = this.counts[parent.id] ?? 0;
          const { min, max } = limitsOf(link, table, true);
          if (keyLinks(table, this.design.relationships.filter((r) => r.sourceTableId === table.id)).length > 0) {
            throw new FactError(`${name} joins two tables, and each pair can be there only once. Choose another table.`);
          }
          const wanted = fact.type === 'top' ? exactCount(rows, fact.percent) : fact.count;
          if (wanted > max) throw new FactError(`A row of ${parent.displayName} can have at most ${max} of ${name}, and this needs ${wanted}. Raise the maximum on the relationship.`);
          if (wanted > rows) throw new FactError(`${name} has ${rows} rows, and this needs ${wanted}.`);
          if (fact.type === 'top' && (wanted < 2 || (parents - 1) * Math.min(wanted - 1, max) < rows - wanted || rows - wanted < (parents - 1) * min)) {
            throw new FactError(`${fact.percent}% of ${rows} rows of ${name} can't be the most with ${parents} rows of ${parent.displayName}. Change the share or the number of rows.`);
          }
          break;
        }
        case 'duplicate': {
          const key = table.columns.filter((c) => c.isPrimaryKey);
          if (table.columns.some((c) => c.isUnique && !c.isPrimaryKey) || key.length !== 1 || key[0].isForeignKey || !['SERIAL', 'INTEGER', 'BIGINT', 'UUID'].includes(key[0].dataType)) {
            throw new FactError(`${name} can't hold the same row twice: it needs a primary key of one number or UUID, and no other unique columns.`);
          }
          if (this.design.relationships.some((r) => r.sourceTableId === table.id && r.relationshipType === 'ONE_TO_ONE')) throw new FactError(`${name} has a one-to-one relationship, so it can't hold the same row twice.`);
          if (this.facts.some((f) => f !== fact && this.place(f).table === table)) throw new FactError(`${name} has another fact, which rows entered twice would make wrong.`);
          if (this.isLine(table)) throw new FactError(`Rows of ${name} are added up into a total, which rows entered twice would make wrong.`);
          if (rows < fact.count) throw new FactError(`${name} has ${rows} rows, and this needs ${fact.count}.`);
          break;
        }
        case 'missing_day':
          if (rows < 30) throw new FactError(`${name} needs at least 30 rows, so that only one day is missing.`);
      }
    }
    for (const a of dated) {
      const above = this.ancestors(a).find((id) => dated.includes(id));
      if (above) throw new FactError(`${this.tables.get(a)!.displayName} depends on ${this.tables.get(above)!.displayName}, and both have a fact about dates. Choose one.`);
    }
  }

  private checkAmount(table: TableDef, columnId: string): void {
    const column = this.column(table, columnId);
    const name = `${table.displayName}.${column.name}`;
    if (!['DECIMAL', 'INTEGER', 'BIGINT'].includes(column.dataType) || column.isPrimaryKey || column.isForeignKey || column.isUnique) throw new FactError(`${name} is not an amount.`);
    if (column.fakerProvider) throw new FactError(`${name} has fake data of its own. Set it to automatic first.`);
    const bill = billColumns(table, this.childrenOf(table));
    if (bill && (bill.columns.total === column || bill.columns.subtotal === column)) {
      const parts = [bill.columns.total, bill.columns.subtotal, bill.line.price, bill.line.total].filter((c) => c !== undefined);
      if (parts.some((c) => c.fakerProvider || (c.dataType === 'DECIMAL') !== (column.dataType === 'DECIMAL'))) {
        throw new FactError(`${name} is added up from columns with fake data of their own, or of another type.`);
      }
    } else if ((bill && Object.values(bill.columns).includes(column)) || Object.values(lineColumns(table)).includes(column) || paymentAmount(table) === column || this.isLine(table)) {
      throw new FactError(`${name} is worked out from other columns. Choose the total it leads to.`);
    }
  }

  /** Whether another table adds this one up. */
  private isLine(table: TableDef): boolean {
    return this.design.tables.some((t) => billColumns(t, this.childrenOf(t))?.lineTable === table);
  }

  private place(fact: Fact): { table: TableDef } {
    const id = 'tableId' in fact ? fact.tableId : this.link(fact.linkColumnId).sourceTableId;
    const table = this.tables.get(id);
    if (!table) throw new FactError('A fact is about a table that is no longer there.');
    return { table };
  }

  private column(table: TableDef, id: string): ColumnDef {
    const column = table.columns.find((c) => c.id === id);
    if (!column) throw new FactError(`A fact is about a column of ${table.displayName} that is no longer there.`);
    return column;
  }

  private link(columnId: string): RelationshipDef {
    const link = this.design.relationships.find((r) => r.sourceColumnId === columnId && r.sourceTableId !== r.targetTableId);
    if (!link || !this.tables.has(link.targetTableId)) throw new FactError('A fact is about a relationship that is no longer there.');
    return link;
  }

  private childrenOf(table: TableDef): TableDef[] {
    return this.design.relationships.filter((r) => r.targetTableId === table.id && r.sourceTableId !== table.id).flatMap((r) => this.tables.get(r.sourceTableId) ?? []);
  }

  private ancestors(tableId: string, seen = new Set<string>()): string[] {
    for (const r of this.design.relationships) {
      if (r.sourceTableId !== tableId || r.targetTableId === tableId || seen.has(r.targetTableId)) continue;
      seen.add(r.targetTableId);
      this.ancestors(r.targetTableId, seen);
    }
    return [...seen];
  }

  // ── While rows are made ────────────────────────────────────────────────────

  /** Whether a fact is about who these rows belong to, so that nothing else may move them. */
  decidesLink(columnId: string): boolean {
    return this.facts.some((f) => 'linkColumnId' in f && f.linkColumnId === columnId);
  }

  /** Gives one parent exactly its share of the children, and everyone else fewer. */
  favourOne(faker: Faker, linkColumnId: string, picks: number[], parents: number, { min, max }: Limits): void {
    const fact = this.facts.find((f): f is FactOf<'top'> => f.type === 'top' && f.linkColumnId === linkColumnId);
    if (!fact) return;
    const wanted = exactCount(picks.length, fact.percent);
    const used = new Array<number>(parents).fill(0);
    for (const p of picks) if (p >= 0) used[p]++;
    const best = used.indexOf(Math.max(...used));
    const most = Math.min(wanted - 1, max);
    const others = (test: (p: number) => boolean): number[] => [...used.keys()].filter((p) => p !== best && test(p));
    const give = (i: number, p: number): void => {
      if (picks[i] >= 0) used[picks[i]]--;
      picks[i] = p;
      used[p]++;
    };
    const mixed = faker.helpers.shuffle(picks.map((_, i) => i));
    for (const i of mixed) if (used[best] < wanted && picks[i] !== best && (picks[i] < 0 || used[picks[i]] > min)) give(i, best);
    for (const i of mixed) {
      const p = picks[i];
      if (p < 0 || !(p === best ? used[best] > wanted : used[p] > most)) continue;
      give(i, faker.helpers.arrayElement(others((o) => used[o] < most)));
    }
  }

  datesOf(faker: Faker, table: TableDef, parentAt: (columnId: string, index: number) => Parent): DatePlan {
    const plan: DatePlan = {};
    const shares = this.facts.filter((f): f is FactOf<'share'> => f.type === 'share' && f.tableId === table.id);
    if (shares.length > 0) plan.exact = new Map(shares.map((f) => [f.columnId, f.percent]));

    // Parents have to be there before the first row that a fact puts at a date
    for (const fact of this.facts) {
      if (!('tableId' in fact) || (fact.type !== 'growth' && fact.type !== 'missing_day') || !this.ancestors(fact.tableId).includes(table.id)) continue;
      const [start, end] = this.window(fact);
      plan.latest = Math.min(plan.latest ?? Infinity, start - 30 * DAY);
      plan.endsAfter = Math.max(plan.endsAfter ?? 0, end);
    }

    const fact = this.facts.find((f) => (f.type === 'growth' || f.type === 'missing_day' || f.type === 'burst') && this.place(f).table === table);
    if (fact?.type === 'growth') plan.starts = (drafts) => this.monthly(faker, fact, drafts.length);
    if (fact?.type === 'missing_day') plan.starts = (drafts) => this.daily(faker, fact, drafts.length);
    if (fact?.type === 'burst') this.burst(faker, plan, table, fact, parentAt);
    return plan;
  }

  /** The time a fact spreads its rows over. */
  private window(fact: FactOf<'growth'> | FactOf<'missing_day'>): [number, number] {
    if (fact.type === 'growth') {
      const months = this.months(fact);
      return [months[0], monthAt(this.now, 0)];
    }
    const days = Math.min(90, Math.floor(this.counts[fact.tableId] / 3));
    return [this.now - days * DAY, this.now];
  }

  /** The starts of the last full months. */
  private months(fact: FactOf<'growth'>): number[] {
    return Array.from({ length: fact.months }, (_, i) => monthAt(this.now, i - fact.months));
  }

  private monthly(faker: Faker, fact: FactOf<'growth'>, rows: number): number[] {
    const weights = this.months(fact).map((_, i) => (1 + fact.percent / 100) ** i);
    const counts = divide(rows, weights);
    this.monthCounts.set(fact, counts);
    return this.months(fact).flatMap((start, i) => {
      const end = monthAt(start, 1);
      return Array.from({ length: counts[i] }, () => faker.number.int({ min: start, max: end - 1 }));
    });
  }

  private daily(faker: Faker, fact: FactOf<'missing_day'>, rows: number): number[] {
    const [start, end] = this.window(fact);
    const days = (end - start) / DAY;
    const missing = faker.number.int({ min: 2, max: days - 3 });
    this.missingDay.set(fact, start + missing * DAY);
    return Array.from({ length: rows }, (_, i) => {
      let day = i < days ? i : faker.number.int({ min: 0, max: days - 1 });
      if (day === missing) day++;
      return start + day * DAY + faker.number.int({ min: 0, max: DAY - 1 });
    });
  }

  private burst(faker: Faker, plan: DatePlan, table: TableDef, fact: FactOf<'burst'>, parentAt: (columnId: string, index: number) => Parent): void {
    const column = this.column(table, fact.linkColumnId);
    plan.starts = (drafts) => {
      const linked = drafts.filter((d) => (d.parents.get(column.id) ?? -1) >= 0);
      const { count } = parentAt(column.id, 0);
      const candidates = faker.helpers.shuffle(Array.from({ length: count }, (_, i) => i));
      const hour = Math.floor((this.now - faker.number.int({ min: DAY, max: 28 * DAY })) / HOUR) * HOUR;
      const suspect = candidates.find((i) => parentAt(column.id, i).from <= hour && parentAt(column.id, i).until >= hour + HOUR);
      // The other parents of a row have to be there by then too
      const others = (d: Draft): boolean => [...d.parents].every(([id, i]) => id === column.id || i < 0 || parentAt(id, i).from <= hour);
      const own = suspect === undefined ? [] : linked.filter((d) => d.parents.get(column.id) === suspect && others(d));
      const chosen = [...own, ...faker.helpers.shuffle(linked.filter((d) => !own.includes(d) && others(d)))].slice(0, fact.count);
      if (suspect === undefined || chosen.length < fact.count) throw new FactError(`Too few rows of ${table.displayName} can be within one hour. Add rows to the tables it depends on.`);
      for (const d of chosen) {
        d.parents.set(column.id, suspect);
        d.row[column.name] = parentAt(column.id, suspect).value;
      }
      plan.move = (start, d) => (d.parents.get(column.id) === suspect && Math.floor(start / HOUR) * HOUR === hour ? start + HOUR : start);
      const step = Math.floor((HOUR * 0.9) / fact.count);
      return drafts.map((d) => {
        const n = chosen.indexOf(d);
        return n < 0 ? undefined : hour + n * step + faker.number.int({ min: 0, max: step - 1 });
      });
    };
  }

  // ── Once every table has its rows ──────────────────────────────────────────

  fitAmounts(ledger: Ledger, data: GeneratedData): void {
    for (const fact of this.facts) {
      if (fact.type !== 'growth' || !fact.amountColumnId) continue;
      const table = this.tables.get(fact.tableId)!;
      const amount = this.column(table, fact.amountColumnId);
      const date = mainDate(table)!;
      const rows = data.get(table.id)!;
      const months = this.months(fact);
      const groups = months.map(() => [] as number[]);
      rows.forEach((row, i) => groups[months.findIndex((m) => m === monthAt(Date.parse(row[date.name] as string), 0))].push(i));

      const units = amount.dataType === 'DECIMAL' ? 100 : 1;
      const sum = (indexes: number[]): number => indexes.reduce((n, i) => n + Math.round(Number(rows[i][amount.name]) * units), 0);
      const weights = months.map((_, i) => (1 + fact.percent / 100) ** i);
      const first = sum(rows.map((_, i) => i)) / weights.reduce((a, b) => a + b, 0);
      const targets = weights.map((w) => Math.max(1, Math.round(first * w)));
      const bill = ledger.billOf(table);
      const isBill = bill && (bill.columns.total === amount || bill.columns.subtotal === amount);
      groups.forEach((group, m) => {
        if (isBill) fitBill(bill, group, amount, targets[m], units);
        else fitPlain(rows, group, amount, targets[m], units);
        if (sum(group) !== targets[m]) throw new FactError(`Could not make ${table.displayName}.${amount.name} grow like that. Add rows.`);
      });
      this.targets.set(fact, targets.map((t) => t / units));
    }
  }

  addDuplicates(faker: Faker, data: GeneratedData): void {
    for (const fact of this.facts) {
      if (fact.type !== 'duplicate') continue;
      const table = this.tables.get(fact.tableId)!;
      const rows = data.get(table.id)!;
      const key = table.columns.find((c) => c.isPrimaryKey)!;
      const date = mainDate(table);
      let next = key.dataType === 'UUID' ? 0 : Math.max(...rows.map((r) => Number(r[key.name])));
      // Not the last moment, so that the copy is not in the future
      const originals = faker.helpers.shuffle(rows.filter((r) => !date || Date.parse(r[date.name] as string) < this.now - HOUR)).slice(0, fact.count);
      if (originals.length < fact.count) throw new FactError(`Too few rows of ${table.displayName} are old enough to be entered twice.`);
      for (const row of originals) {
        const copy: Row = { ...row, [key.name]: key.dataType === 'UUID' ? faker.string.uuid() : ++next };
        if (date?.dataType === 'TIMESTAMP') copy[date.name] = new Date(Date.parse(row[date.name] as string) + faker.number.int({ min: 1, max: 50 }) * 1_000).toISOString();
        rows.push(copy);
      }
    }
  }

  /** How many rows each table really gets, with those entered twice. */
  extraRows(tableId: string): number {
    return this.facts.reduce((n, f) => n + (f.type === 'duplicate' && f.tableId === tableId ? f.count : 0), 0);
  }

  // ── The answer key ─────────────────────────────────────────────────────────

  answers(data: GeneratedData, dialect: DbDialect): Answer[] {
    return this.facts.map((fact) => this.answer(fact, data, dialect));
  }

  private answer(fact: Fact, data: GeneratedData, dialect: DbDialect): Answer {
    const { table } = this.place(fact);
    const rows = data.get(table.id) ?? [];
    const pg = dialect === 'postgresql';
    const q = (name: string): string => quoteIdent(name, dialect);
    const from = q(table.name);
    const date = mainDate(table);
    /** The date column in UTC, whatever the session's time zone. */
    const utc = (prefix = ''): string => (pg && date!.dataType === 'TIMESTAMP' ? `${prefix}${q(date!.name)} AT TIME ZONE 'UTC'` : `${prefix}${q(date!.name)}`);
    const format = (value: string, pattern: 'month' | 'day' | 'hour'): string => {
      const patterns = { month: ['YYYY-MM', '%Y-%m'], day: ['YYYY-MM-DD', '%Y-%m-%d'], hour: ['YYYY-MM-DD HH24:00', '%Y-%m-%d %H:00'] }[pattern];
      return pg ? `to_char(${value}, '${patterns[0]}')` : `DATE_FORMAT(${value}, '${patterns[1]}')`;
    };
    const text = (value: unknown): string => String(value);

    switch (fact.type) {
      case 'growth': {
        const amount = fact.amountColumnId ? this.column(table, fact.amountColumnId) : undefined;
        const targets = this.targets.get(fact) ?? this.monthCounts.get(fact)!;
        const what = amount ? `the ${label(amount.name)} of ${table.displayName}` : `the number of ${table.displayName}`;
        return {
          type: fact.type,
          question: `What is ${what} in each month? It ${fact.percent < 0 ? 'shrinks' : 'grows'} ${Math.abs(fact.percent)}% a month.`,
          columns: ['month', amount?.name ?? 'rows'],
          rows: this.months(fact).map((m, i) => [iso(m).slice(0, 7), amount?.dataType === 'DECIMAL' ? targets[i].toFixed(2) : text(targets[i])]),
          sql: `SELECT ${format(utc(), 'month')} AS month, ${amount ? `SUM(${q(amount.name)}) AS ${q(amount.name)}` : `COUNT(*) AS ${q('rows')}`}\nFROM ${from}\nGROUP BY 1\nORDER BY 1;`,
        };
      }
      case 'share': {
        const column = this.column(table, fact.columnId);
        return {
          type: fact.type,
          question: `How many of ${table.displayName} have ${label(column.name)}? It is ${fact.percent}% of them.`,
          columns: [column.name, 'total'],
          rows: [[text(rows.filter((r) => r[column.name] !== null).length), text(rows.length)]],
          sql: `SELECT COUNT(${q(column.name)}) AS ${q(column.name)}, COUNT(*) AS total\nFROM ${from};`,
        };
      }
      case 'top': {
        const column = this.column(table, fact.linkColumnId);
        const [[best, count]] = [...countBy(rows.filter((r) => r[column.name] !== null), (r) => text(r[column.name]))].sort((a, b) => b[1] - a[1]);
        return {
          type: fact.type,
          question: `Which of ${this.tables.get(this.link(column.id).targetTableId)!.displayName} has the most ${table.displayName}, and how many? It is ${fact.percent}% of them.`,
          columns: [column.name, 'rows'],
          rows: [[best, text(count)]],
          sql: `SELECT ${q(column.name)}, COUNT(*) AS ${q('rows')}\nFROM ${from}\nWHERE ${q(column.name)} IS NOT NULL\nGROUP BY ${q(column.name)}\nORDER BY 2 DESC\nLIMIT 1;`,
        };
      }
      case 'burst': {
        const column = this.column(table, fact.linkColumnId);
        const hourOf = (r: Row): string => `${text(r[date!.name]).slice(0, 13).replace('T', ' ')}:00`;
        const groups = countBy(rows.filter((r) => r[column.name] !== null), (r) => JSON.stringify([text(r[column.name]), hourOf(r)]));
        return {
          type: fact.type,
          question: `Which of ${this.tables.get(this.link(column.id).targetTableId)!.displayName} has ${fact.count} or more ${table.displayName} within one hour, and when?`,
          columns: [column.name, 'hour', 'rows'],
          rows: [...groups].filter(([, n]) => n >= fact.count).map(([k, n]) => [...(JSON.parse(k) as string[]), text(n)]).sort(compareRows(1)),
          sql: `SELECT ${q(column.name)}, ${format(utc(), 'hour')} AS ${q('hour')}, COUNT(*) AS ${q('rows')}\nFROM ${from}\nWHERE ${q(column.name)} IS NOT NULL\nGROUP BY 1, 2\nHAVING COUNT(*) >= ${fact.count}\nORDER BY 2, 1;`,
        };
      }
      case 'missing_day': {
        const day = iso(this.missingDay.get(fact)!).slice(0, 10);
        const d = pg ? `(${utc()})::date` : `DATE(${utc()})`;
        return {
          type: fact.type,
          question: `On which day are there no ${table.displayName}, though there are some before and after?`,
          columns: ['day'],
          rows: [[day]],
          // The day after a row that has no row, but has rows later on
          sql: `SELECT ${pg ? "to_char(day + 1, 'YYYY-MM-DD')" : "DATE_FORMAT(day + INTERVAL 1 DAY, '%Y-%m-%d')"} AS day\nFROM (SELECT DISTINCT ${d} AS day FROM ${from}) AS days\nWHERE NOT EXISTS (SELECT 1 FROM ${from} WHERE ${d} = days.day + ${pg ? '1' : 'INTERVAL 1 DAY'})\n  AND days.day < (SELECT MAX(${d}) FROM ${from})\nORDER BY 1;`,
        };
      }
      case 'duplicate': {
        const key = table.columns.find((c) => c.isPrimaryKey)!;
        const timed = date?.dataType === 'TIMESTAMP' ? date : undefined;
        const same = table.columns.filter((c) => c !== key && c !== timed && c.dataType !== 'JSON');
        const signature = (r: Row): string => JSON.stringify(same.map((c) => r[c.name] ?? null));
        const seen = new Map<string, Row[]>();
        for (const r of rows) seen.set(signature(r), [...(seen.get(signature(r)) ?? []), r]);
        const at = (r: Row): number => Date.parse(r[timed!.name] as string);
        const later = (a: Row, b: Row): boolean => (timed ? at(b) > at(a) && at(b) - at(a) <= 60_000 : text(b[key.name]) > text(a[key.name]));
        const pairs = [...seen.values()].flatMap((group) => group.flatMap((a) => group.filter((b) => b !== a && later(a, b)).map((b) => [text(a[key.name]), text(b[key.name])])));
        const equal = (c: ColumnDef): string => (pg ? `b.${q(c.name)} IS NOT DISTINCT FROM a.${q(c.name)}` : `b.${q(c.name)} <=> a.${q(c.name)}`);
        const after = timed
          ? `b.${q(timed.name)} > a.${q(timed.name)} AND b.${q(timed.name)} <= a.${q(timed.name)} + INTERVAL ${pg ? "'60 seconds'" : '60 SECOND'}`
          : `${pg ? `b.${q(key.name)}::text > a.${q(key.name)}::text` : `CAST(b.${q(key.name)} AS CHAR) > CAST(a.${q(key.name)} AS CHAR)`}`;
        return {
          type: fact.type,
          question: `Which ${table.displayName} were entered twice${timed ? ' within a minute' : ''}?`,
          columns: ['first', 'again'],
          rows: pairs.sort(compareRows(0)),
          sql: `SELECT a.${q(key.name)} AS ${q('first')}, b.${q(key.name)} AS again\nFROM ${from} a\nJOIN ${from} b ON ${[after, ...same.map(equal)].join('\n  AND ')}\nORDER BY ${pg ? `a.${q(key.name)}::text COLLATE "C"` : `CAST(a.${q(key.name)} AS CHAR)`};`,
        };
      }
    }
  }
}

// ── Making amounts fit ───────────────────────────────────────────────────────

/** Scales plain amounts until they add up to the target. All in whole units, such as cents. */
function fitPlain(rows: Row[], group: number[], column: ColumnDef, target: number, units: number): void {
  const values = group.map((i) => Math.max(0, Math.round(Number(rows[i][column.name]) * units)));
  const total = values.reduce((a, b) => a + b, 0);
  const fitted = values.map((v) => (total === 0 ? 0 : Math.floor((v * target) / total)));
  // Rounding down leaves less than one unit for each row
  let left = target - fitted.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % fitted.length) {
    const share = total === 0 ? Math.ceil(left / fitted.length) : 1;
    fitted[i] += Math.min(share, left);
    left -= Math.min(share, left);
  }
  group.forEach((i, n) => put(rows[i], column, fitted[n] / units));
}

/**
 * Changes the prices on the lines until the totals of these rows add up to the
 * target. A line keeps the price at the time of sale, so it may differ from
 * the product's.
 */
function fitBill(bill: Bill, group: number[], amount: ColumnDef, target: number, units: number): void {
  const { line, columns } = bill;
  const inUnits = (row: Row, c: ColumnDef | undefined): number => (c ? Math.round(Number(row[c.name] ?? 0) * units) : 0);
  const price = line.price ?? line.total!;
  const setPrice = (l: Row, value: number): void => {
    put(l, price, value / units);
    if (line.price && line.total) put(l, line.total, ((line.quantity ? Number(l[line.quantity.name]) : 1) * value) / units);
  };
  const sum = (): number => group.reduce((n, i) => n + inUnits(bill.rows[i], amount), 0);

  const fixed = amount === columns.total ? group.reduce((n, i) => n + inUnits(bill.rows[i], columns.shipping), 0) : 0;
  const keepShipping = target > fixed * 2;
  if (!keepShipping) for (const i of group) put(bill.rows[i], columns.shipping, 0);
  for (const i of group) settle(bill, i);
  const base = keepShipping ? fixed : 0;
  const factor = sum() - base > 0 ? (target - base) / (sum() - base) : 0;
  const lines = group.flatMap((i) => bill.lines[i].map((l) => ({ i, l })));
  if (lines.length === 0) return;
  for (const { l } of lines) setPrice(l, Math.max(1, Math.round(inUnits(l, price) * factor)));
  for (const i of group) {
    put(bill.rows[i], columns.discount, (inUnits(bill.rows[i], columns.discount) * factor) / units);
    settle(bill, i);
  }

  // What rounding left over, a line at a time
  let left = target - sum();
  for (let pass = 0; pass < 50 && left !== 0; pass++) {
    // A line of one is the only kind that can move a total by a single unit
    if (pass === 1 && line.quantity && line.price) {
      const { i, l } = lines[0];
      put(l, line.quantity, 1);
      setPrice(l, inUnits(l, price));
      settle(bill, i);
      left = target - sum();
    }
    for (const { i, l } of lines) {
      if (left === 0) break;
      const quantity = line.quantity && line.price ? Number(l[line.quantity.name]) : 1;
      const [before, old] = [inUnits(bill.rows[i], amount), inUnits(l, price)];
      const step = Math.trunc(left / (quantity * (columns.tax && amount === columns.total ? 1.1 : 1))) || Math.sign(left);
      setPrice(l, Math.max(1, old + step));
      settle(bill, i);
      const now = left - (inUnits(bill.rows[i], amount) - before);
      if (Math.abs(now) < Math.abs(left)) left = now;
      else {
        setPrice(l, old);
        settle(bill, i);
      }
    }
  }
  // One unit can be out of reach when tax rounds along with the price: it goes to the tax
  if (left !== 0 && columns.tax && amount === columns.total) {
    const row = bill.rows[group[0]];
    put(row, columns.tax, (inUnits(row, columns.tax) + left) / units);
    put(row, amount, (inUnits(row, amount) + left) / units);
  }
}

// ── Small things ─────────────────────────────────────────────────────────────

/** Midnight UTC on the first of the month, some months from the one `time` is in. */
function monthAt(time: number, offset: number): number {
  const d = new Date(time);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1);
}

/** Splits rows by weight, at least one each, without losing any to rounding. */
function divide(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const spare = total - weights.length;
  const exact = weights.map((w) => (w / sum) * spare);
  const counts = exact.map(Math.floor);
  const left = spare - counts.reduce((a, b) => a + b, 0);
  const byRest = exact.map((e, i) => [e - counts[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of byRest.slice(0, left)) counts[i]++;
  return counts.map((c) => c + 1);
}

function countBy(rows: Row[], key: (r: Row) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(key(r), (counts.get(key(r)) ?? 0) + 1);
  return counts;
}

function compareRows(column: number) {
  return (a: string[], b: string[]): number => (a[column] < b[column] ? -1 : a[column] > b[column] ? 1 : a[0] < b[0] ? -1 : 1);
}

const iso = (time: number): string => new Date(time).toISOString();
const label = (name: string): string => name.replace(/_/g, ' ');
