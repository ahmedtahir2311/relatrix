import { randomInt } from 'crypto';
import type { LabConfig, LiveReport } from '@relatrix/contracts';
import { DAY, dateColumns, timeline, type Design, type LiveEvent } from '@relatrix/engine';
import { ExpectedError } from '../../../common/error-tracking';
import type { LiveScript } from '../../../database/schema/lab-runs';
import type { IDbDriver } from '../../../integrations/target-db/db-driver.interface';
import type { ConnectionsService, SavedConnection } from '../../connections';
import type { RunContext } from './context';

const TICK_MS = 250;
/** Changes sent at once, when many are due. */
const BATCH = 100;
/** How often the page hears of it, and a stop is noticed. */
const REPORT_MS = 1_000;

export interface LiveSaver {
  report(report: LiveReport, done: number): Promise<void>;
}

const quote = (name: string, dialect: SavedConnection['row']['dialect']): string => (dialect === 'mysql' ? `\`${name.replace(/`/g, '``')}\`` : `"${name.replace(/"/g, '""')}"`);

/** Decides on the whole story, starting from the rows that are there. */
export async function writeScript({ config, schema }: RunContext<LabConfig<'live'>>, connection: SavedConnection, connections: ConnectionsService): Promise<LiveScript> {
  const design: Design = { tables: schema.tables, relationships: schema.relationships };

  const total = config.minutes * config.rowsPerMinute;
  const dated = design.tables.filter((t) => dateColumns(t).length > 0);
  if (dated.length === 0) throw new ExpectedError('No table has a date that says when a row began, such as created_at, so nothing would happen over time.');
  // Things that don't happen at a time, such as products, are there from the start
  const still = design.tables.filter((t) => !dated.includes(t) && !design.relationships.some((r) => r.sourceTableId === t.id));
  const busy = design.tables.filter((t) => !still.includes(t));
  const rows = Object.fromEntries(design.tables.map((t) => [t.id, still.includes(t) ? 10 : Math.max(5, Math.round(total / busy.length))]));

  const offsets = await connections.use(connection, async (driver) => {
    const found: Record<string, number> = {};
    for (const t of design.tables) {
      const key = t.columns.find((c) => (c.isPrimaryKey && ['SERIAL', 'INTEGER', 'BIGINT'].includes(c.dataType)) || c.dataType === 'SERIAL');
      const name = (x: string): string => quote(x, connection.row.dialect);
      try {
        const { rows: [row] } = await driver.executeQuery(`SELECT ${key ? `COALESCE(MAX(${name(key.name)}), 0)` : '0'} AS n FROM ${name(t.name)}`);
        found[t.id] = Number(row?.n ?? 0);
      } catch (err) {
        throw new ExpectedError(`The database is not ready for ${t.name}: ${(err as Error).message}. Create the tables first, under Migrate.`);
      }
    }
    return found;
  });

  // From the start of a day a while back, so that every rhythm comes by
  const length = config.minutes * 60_000 * config.speed;
  const start = Math.floor((Date.now() - length) / DAY) * DAY;
  const seed = config.seed ?? randomInt(2 ** 31);
  return {
    start: new Date(start).toISOString(),
    end: new Date(start + length).toISOString(),
    seed,
    // From the seed, so that a replay is the same to the letter
    tag: `r${seed.toString(36)}`,
    rows, offsets, design, done: 0,
  };
}

export function eventsOf(script: LiveScript, config: LabConfig<'live'>, dialect: SavedConnection['row']['dialect']): LiveEvent[] {
  return timeline(script.design as Design, { ...script, start: new Date(script.start), end: new Date(script.end), rhythm: config.rhythm }, dialect);
}

/** Makes the changes as their time comes, until the end or until `progress` throws. */
export async function play(
  { config, progress }: Pick<RunContext<LabConfig<'live'>>, 'config' | 'progress'>,
  script: LiveScript,
  events: LiveEvent[],
  driver: IDbDriver,
  save: LiveSaver,
  clock: { now: () => number; sleep: (ms: number) => Promise<void> } = { now: Date.now, sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) },
): Promise<LiveReport> {
  const begin = Date.parse(script.start);
  const length = Date.parse(script.end) - begin;
  const started = clock.now();
  const report: LiveReport = { kind: 'live', inserted: 0, updated: 0, refused: 0, firstError: null, clock: script.start, recent: [], rewound: false };
  let done = 0;
  let reported = -Infinity;

  const tell = async (): Promise<void> => {
    reported = clock.now();
    await save.report(report, done);
    await progress(Math.min(99, Math.round(((Date.parse(report.clock) - begin) / length) * 100)), 'Running');
  };
  try {
    for (;;) {
      const at = begin + Math.min(length, (clock.now() - started) * config.speed);
      let due = done;
      while (due < events.length && events[due].at <= at && due - done < BATCH) due++;
      if (due > done) {
        await apply(events.slice(done, due), driver, report);
        done = due;
      }
      report.clock = new Date(at).toISOString();
      if (clock.now() - reported >= REPORT_MS) await tell();
      if (at >= begin + length && (done >= events.length || events[done].at > at)) break;
      if (due === events.length || events[due]?.at > at) await clock.sleep(TICK_MS);
    }
  } finally {
    // Whatever ended it, taking it back needs to know how far it got
    await save.report(report, done);
  }
  return report;
}

async function apply(events: LiveEvent[], driver: IDbDriver, report: LiveReport): Promise<void> {
  const count = (e: LiveEvent): void => {
    if (e.kind === 'insert') report.inserted++;
    else report.updated++;
    report.recent = [e.text, ...report.recent].slice(0, 12);
  };
  try {
    await driver.executeSql(`BEGIN;\n${events.map((e) => e.sql).join('\n')}\nCOMMIT;`);
    events.forEach(count);
  } catch {
    // One bad change takes the others with it, so they go one at a time
    await driver.executeSql('ROLLBACK;');
    for (const e of events) {
      try {
        await driver.executeSql(e.sql);
        count(e);
      } catch (err) {
        report.refused++;
        report.firstError ??= (err as Error).message;
      }
    }
  }
}

/** Takes the rows of a run out again, children first. */
export async function rewind(events: LiveEvent[], driver: IDbDriver): Promise<void> {
  const undo = events.flatMap((e) => (e.undo ? [e.undo] : [])).reverse();
  for (let i = 0; i < undo.length; i += BATCH) await driver.executeSql(`BEGIN;\n${undo.slice(i, i + BATCH).join('\n')}\nCOMMIT;`);
}
