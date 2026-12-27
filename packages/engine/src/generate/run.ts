import type { DbDialect, Fact, GenerationReport } from '@relatrix/contracts';
import type { Design, TableDef } from '../types';
import { addDifficult, refusals } from './difficult';
import { FakerEngine, topologicalSort, type GeneratedData } from './engine';
import { FactPlan } from './facts';
import { planRowCounts } from './parents';
import { keyChanges, type Beside } from './timeline';

export interface GenerateOptions {
  /** Table ID → rows. */
  rows: Record<string, number>;
  seed?: number;
  locale?: string;
  /** The day the rows are made for. */
  today?: Date;
  realistic?: boolean;
  difficult?: number;
  facts?: Fact[];
  /** For a database that has rows already. */
  beside?: Beside;
}

export interface Generated {
  /** Parents before children. */
  tables: TableDef[];
  data: GeneratedData;
  /** What to know about the rows, with SQL for one database. */
  report: (dialect: DbDialect) => GenerationReport;
}

/**
 * Row counts that fit the relationships, and what had to change. Throws a
 * FactError when a fact can't be true with them.
 */
export function planGeneration(design: Design, options: GenerateOptions): { tables: TableDef[]; counts: Record<string, number>; warnings: string[] } {
  const tables = topologicalSort(design.tables, design.relationships);
  const plan = planRowCounts(tables, design.relationships, (id) => options.rows[id] ?? 0, options.realistic ?? true);
  factPlan(design, options, plan.counts);
  return { tables, ...plan };
}

function factPlan(design: Design, options: GenerateOptions, counts: Record<string, number>): FactPlan | undefined {
  return options.facts?.length ? new FactPlan(design, options.facts, counts, options.today ?? new Date()) : undefined;
}

/**
 * Makes the rows, a table at a time, so that a caller can report progress or
 * stop in between. The same options give the same rows.
 */
export function* generateTables(design: Design, options: GenerateOptions): Generator<{ table: TableDef; rows: number }, Generated> {
  const realistic = options.realistic ?? true;
  const tables = topologicalSort(design.tables, design.relationships);
  const facts = factPlan(design, options, options.rows);
  const engine = new FakerEngine(options.seed, options.locale, { realistic, now: options.today, facts });
  const all = new Map(design.tables.map((t) => [t.id, t]));
  const data: GeneratedData = new Map();
  for (const table of tables) {
    const rows = engine.generateTable(table, options.rows[table.id] ?? 0, all, data, design.relationships);
    data.set(table.id, rows);
    yield { table, rows: rows.length };
  }
  engine.finish(tables, design.relationships, data);
  if (options.beside) {
    const change = keyChanges(design, options.beside);
    for (const t of tables) for (const row of data.get(t.id)!) for (const c of t.columns) row[c.name] = change(c, row[c.name]);
  }
  // After the totals, which these values would spoil
  const difficult = options.difficult ? addDifficult(engine.faker, tables, data, options.difficult) : { rows: [], total: 0 };

  return {
    tables,
    data,
    report: (dialect) => ({
      answers: facts?.answers(data, dialect) ?? [],
      difficult: difficult.rows,
      difficultTotal: difficult.total,
      refusals: options.difficult ? refusals(design, tables, data, dialect) : [],
    }),
  };
}

/** All of it at once. Fits the row counts first. */
export function generate(design: Design, options: GenerateOptions): Generated {
  const steps = generateTables(design, { ...options, rows: planGeneration(design, options).counts });
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}
