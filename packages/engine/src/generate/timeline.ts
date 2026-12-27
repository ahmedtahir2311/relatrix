import type { DbDialect, LiveRhythm } from '@relatrix/contracts';
import type { Faker } from '@faker-js/faker';
import type { ColumnDef, Design, TableDef } from '../types';
import { FakerEngine, quoteIdent, sqlLiteral, topologicalSort, type GeneratedData } from './engine';
import { planRowCounts } from './parents';
import { DAY, HOUR, dateColumns, statusSteps } from './realism';

type Row = Record<string, unknown>;

export interface TimelineOptions {
  /** Table ID → rows. */
  rows: Record<string, number>;
  seed: number;
  start: Date;
  end: Date;
  rhythm: LiveRhythm;
  /** Table ID → the highest number already used by its key. */
  offsets: Record<string, number>;
  /** Added to unique text, so that it can't repeat what is there. */
  tag: string;
}

/** What rows have to stay clear of in a database that has some. */
export interface Beside {
  /** Column ID, or table ID for its key → the highest number already used. */
  offsets: Record<string, number>;
  tag: string;
}

/** One change to the database, at a made-up time. */
export interface LiveEvent {
  at: number;
  kind: 'insert' | 'update';
  /** What happened, in a few words. */
  text: string;
  sql: string;
  /** Takes an inserted row out again. */
  undo?: string;
}

/**
 * The life of a business as a list of changes: rows appear, and change as
 * their dates come by. It is worked out in full beforehand, so the same
 * options always give the same story.
 */
export function timeline(design: Design, options: TimelineOptions, dialect: DbDialect): LiveEvent[] {
  const [start, end] = [options.start.getTime(), options.end.getTime()];
  const pace = paceOf(options.rhythm, start, end);
  const window = { start, end, pick: (faker: Faker, from: number, to: number) => pick(faker, pace, from, to) };
  const engine = new FakerEngine(options.seed, 'en', { realistic: true, window });
  const tables = topologicalSort(design.tables, design.relationships);
  const { counts } = planRowCounts(tables, design.relationships, (id) => options.rows[id] ?? 0, true);
  const all = new Map(design.tables.map((t) => [t.id, t]));
  const data: GeneratedData = new Map();
  for (const t of tables) data.set(t.id, engine.generateTable(t, counts[t.id], all, data, design.relationships));
  engine.finish(tables, design.relationships, data);

  const change = keyChanges(design, options);
  const events = tables.flatMap((t, order) => (engine.drafts.get(t.id) ?? []).flatMap((d) => eventsOf(t, d.row, Math.max(d.start ?? start, start), change, dialect).map((e, n) => ({ ...e, order, n }))));
  // At one moment, parents come before children and a row before its changes
  events.sort((a, b) => a.at - b.at || a.order - b.order || a.n - b.n);
  return events.map(({ order: _order, n: _n, ...event }) => event);
}

function eventsOf(table: TableDef, row: Row, start: number, change: (c: ColumnDef, value: unknown) => unknown, dialect: DbDialect): LiveEvent[] {
  const q = (name: string): string => quoteIdent(name, dialect);
  const [status] = statusSteps(table);
  const later = dateColumns(table)
    .slice(1)
    .map(({ column }) => ({ column, at: row[column.name] === null ? NaN : Date.parse(row[column.name] as string) }))
    // A due date is known from the start
    .filter(({ column, at }) => at > start && column.isNullable && !/^(due|expir\w*|until|renew\w*|scheduled)/i.test(column.name))
    .sort((a, b) => a.at - b.at);

  const first: Row = { ...row };
  for (const { column } of later) first[column.name] = null;
  if (status && later.some((l) => status.steps.some((s) => s.date === l.column.name))) {
    const reached = status.steps.filter((s) => first[s.date] !== null);
    first[status.column.name] = reached.at(-1)?.value ?? status.before[0] ?? row[status.column.name];
  }

  const literal = (c: ColumnDef, value: unknown): string => sqlLiteral(change(c, value), c.dataType, dialect);
  const key = table.columns.filter((c) => c.isPrimaryKey);
  const where = (key.length > 0 ? key : table.columns).map((c) => `${q(c.name)} = ${literal(c, row[c.name])}`).join(' AND ');
  const name = `${table.name}${key.length === 1 ? ` ${String(change(key[0], row[key[0].name]))}` : ''}`;
  const events: LiveEvent[] = [{
    at: start,
    kind: 'insert',
    text: `New ${name}`,
    sql: `INSERT INTO ${q(table.name)} (${table.columns.map((c) => q(c.name)).join(', ')}) VALUES (${table.columns.map((c) => literal(c, first[c.name])).join(', ')});`,
    undo: `DELETE FROM ${q(table.name)} WHERE ${where};`,
  }];
  if (key.length === 0) return events;
  later.forEach(({ column, at }, i) => {
    const set = [`${q(column.name)} = ${literal(column, row[column.name])}`];
    const step = status?.steps.find((s) => s.date === column.name);
    // The last change brings the row to how it ends: delivered, or returned
    const value = i === later.length - 1 && step ? row[status.column.name] : step?.value;
    if (step) set.push(`${q(status.column.name)} = ${literal(status.column, value)}`);
    events.push({
      at,
      kind: 'update',
      text: `${name}: ${step ? String(value) : column.name.replace(/_/g, ' ')}`,
      sql: `UPDATE ${q(table.name)} SET ${set.join(', ')} WHERE ${where};`,
    });
  });
  return events;
}

/** Keeps keys and unique text clear of the rows that are there already. */
export function keyChanges(design: Design, { offsets, tag }: Beside): (c: ColumnDef, value: unknown) => unknown {
  const rule = new Map<string, (value: unknown) => unknown>();
  for (const t of design.tables) {
    for (const c of t.columns) {
      if (!c.isPrimaryKey && !c.isUnique && c.dataType !== 'SERIAL') continue;
      if (['SERIAL', 'INTEGER', 'BIGINT'].includes(c.dataType) && (c.isPrimaryKey || c.dataType === 'SERIAL')) rule.set(c.id, (v) => Number(v) + (offsets[c.id] ?? offsets[t.id] ?? 0));
      else if (offsets[c.id]) rule.set(c.id, (v) => Number(v) + offsets[c.id]);
      // The same seed makes the same IDs again
      if (c.dataType === 'UUID') rule.set(c.id, (v) => `${String(v).slice(0, 24)}${uuidEnd(tag)}`);
      if (['VARCHAR', 'TEXT'].includes(c.dataType)) {
        rule.set(c.id, (v) => {
          const [name, ...domain] = String(v).split('@');
          return domain.length > 0 ? `${name}+${tag}@${domain.join('@')}` : `${name.slice(0, 200)}-${tag}`;
        });
      }
    }
  }
  // A link repeats what became of the key it points at, however many links away
  const parents = new Map(design.relationships.map((r) => [r.sourceColumnId, r.targetColumnId]));
  const rootOf = (id: string, seen = new Set<string>()): string => (parents.has(id) && !seen.has(id) ? rootOf(parents.get(id)!, seen.add(id)) : id);
  return (c, value) => (value === null || value === undefined ? value : (rule.get(rootOf(c.id))?.(value) ?? value));
}

/** 12 hex digits that stand for the tag. */
function uuidEnd(tag: string): string {
  return [...tag].map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('').slice(0, 12).padStart(12, '0');
}

// ── Rhythm ───────────────────────────────────────────────────────────────────

/** How busy a moment is, from 0 to 1. */
export function paceOf(rhythm: LiveRhythm, start: number, end: number): (at: number) => number {
  if (rhythm === 'steady') return () => 1;
  if (rhythm === 'sale') {
    const middle = (start + end) / 2;
    return (at) => (Math.abs(at - middle) < (end - start) / 20 ? 1 : 0.1);
  }
  return (at) => {
    const hour = Math.floor((at % DAY) / HOUR);
    // January 1, 1970 was a Thursday
    const isFriday = (Math.floor(at / DAY) + 4) % 7 === 5;
    return (hour < 7 ? 0.05 : hour < 9 || hour > 21 ? 0.3 : 0.55) * (isFriday ? 1.8 : 1);
  };
}

function pick(faker: Faker, pace: (at: number) => number, from: number, to: number): number {
  if (to <= from) return from;
  let at = from;
  for (let attempt = 0; attempt < 30; attempt++) {
    at = faker.number.int({ min: from, max: to });
    if (faker.number.float({ min: 0, max: 1 }) < pace(at)) break;
  }
  return at;
}
