import { postgresBuilder } from '@relatrix/engine';

// Works on the statements of compareDesign, which are always written alike

const NAME = '"(?:[^"]|"")+"';
const pattern = (text: string): RegExp => new RegExp(`^${text.replace(/<name>/g, `(${NAME})`)}$`, 's');

const FOREIGN_KEY = pattern('ALTER TABLE <name> ADD CONSTRAINT <name> (FOREIGN KEY .*);');
const FOREIGN_KEY_PARTS = pattern(`ALTER TABLE <name> ADD CONSTRAINT ${NAME} FOREIGN KEY \\(<name>\\) REFERENCES <name> \\(<name>\\).*;`);
const UNIQUE = pattern('ALTER TABLE <name> ADD CONSTRAINT <name> UNIQUE \\(<name>\\);');
const NOT_NULL = pattern('ALTER TABLE <name> ALTER COLUMN <name> SET NOT NULL;');
const INDEX = pattern('CREATE INDEX (.*)');
const TYPE = pattern('ALTER TABLE <name> ALTER COLUMN <name> TYPE (.*?) USING .*;');
const RENAME_TABLE = pattern('ALTER TABLE <name> RENAME TO <name>;');
const RENAME_COLUMN = pattern('ALTER TABLE <name> RENAME COLUMN <name> TO <name>;');

const bare = (quoted: string): string => quoted.slice(1, -1).replace(/""/g, '"');

/** The same changes in steps that keep others waiting less. Each step commits by itself. */
export function saferSteps(statements: string[], existingTables: Set<string>): string[] | null {
  let changed = false;
  const steps = statements.flatMap((sql) => {
    const table = new RegExp(`^(?:ALTER TABLE|CREATE INDEX ${NAME} ON) (${NAME})`).exec(sql)?.[1];
    // Nobody waits for a table that is not there yet
    if (!table || !existingTables.has(bare(table))) return [sql];
    const better = split(sql);
    if (better) changed = true;
    return better ?? [sql];
  });
  return changed ? steps : null;
}

function split(sql: string): string[] | null {
  let m = FOREIGN_KEY.exec(sql);
  if (m) return [`ALTER TABLE ${m[1]} ADD CONSTRAINT ${m[2]} ${m[3]} NOT VALID;`, `ALTER TABLE ${m[1]} VALIDATE CONSTRAINT ${m[2]};`];
  m = UNIQUE.exec(sql);
  if (m) return [`CREATE UNIQUE INDEX CONCURRENTLY ${m[2]} ON ${m[1]} (${m[3]});`, `ALTER TABLE ${m[1]} ADD CONSTRAINT ${m[2]} UNIQUE USING INDEX ${m[2]};`];
  m = NOT_NULL.exec(sql);
  if (m) {
    const check = postgresBuilder.q(postgresBuilder.trunc(`nn_${bare(m[1])}_${bare(m[2])}`));
    return [
      `ALTER TABLE ${m[1]} ADD CONSTRAINT ${check} CHECK (${m[2]} IS NOT NULL) NOT VALID;`,
      `ALTER TABLE ${m[1]} VALIDATE CONSTRAINT ${check};`,
      `ALTER TABLE ${m[1]} ALTER COLUMN ${m[2]} SET NOT NULL;`,
      `ALTER TABLE ${m[1]} DROP CONSTRAINT ${check};`,
    ];
  }
  m = INDEX.exec(sql);
  return m ? [`CREATE INDEX CONCURRENTLY ${m[1]}`] : null;
}

/** What only a change to the plan can improve. */
export function adviceFor(statements: string[]): string[] {
  return statements.flatMap((sql) => {
    const m = TYPE.exec(sql);
    return m
      ? [`Changing the type of ${bare(m[1])}.${bare(m[2])} can rewrite the whole table while nobody can read it. For a large table, add a new column, fill it a few thousand rows at a time, let the app use it, and drop the old one later.`]
      : [];
  });
}

export interface RowCheck {
  table: string;
  column: string;
  rule: string;
  /** Counts the rows that break the rule. */
  sql: string;
}

/** Counts, for the database as it is now, the rows that the new rules would refuse. */
export function rowChecks(statements: string[], columns: Map<string, Set<string>>): RowCheck[] {
  const tables = new Map<string, string>();
  const renamed = new Map<string, string>();
  for (const sql of statements) {
    let m = RENAME_TABLE.exec(sql);
    if (m) tables.set(m[2], m[1]);
    m = RENAME_COLUMN.exec(sql);
    if (m) renamed.set(`${m[1]}.${m[3]}`, m[2]);
  }
  /** Names as the database has them before any rename. */
  const now = (table: string, column: string): [string, string] | null => {
    const [t, c] = [tables.get(table) ?? table, renamed.get(`${table}.${column}`) ?? column];
    return columns.get(bare(t))?.has(bare(c)) ? [t, c] : null;
  };

  return statements.flatMap((sql): RowCheck[] => {
    const check = (at: [string, string] | null, rule: string, query: (t: string, c: string) => string): RowCheck[] =>
      at ? [{ table: bare(at[0]), column: bare(at[1]), rule, sql: query(...at) }] : [];
    let m = NOT_NULL.exec(sql);
    if (m) return check(now(m[1], m[2]), 'is required', (t, c) => `SELECT count(*) AS n FROM ${t} WHERE ${c} IS NULL`);
    m = UNIQUE.exec(sql);
    if (m) return check(now(m[1], m[3]), 'is unique', (t, c) => `SELECT count(*) AS n FROM (SELECT 1 FROM ${t} WHERE ${c} IS NOT NULL GROUP BY ${c} HAVING count(*) > 1) AS repeated`);
    m = TYPE.exec(sql);
    if (m && m[3] === 'VARCHAR(255)') return check(now(m[1], m[2]), 'has at most 255 characters', (t, c) => `SELECT count(*) AS n FROM ${t} WHERE length(${c}::text) > 255`);
    m = FOREIGN_KEY_PARTS.exec(sql);
    const target = m && now(m[3], m[4]);
    if (m && target) {
      return check(now(m[1], m[2]), `is in ${bare(target[0])}`, (t, c) => `SELECT count(*) AS n FROM ${t} AS child WHERE child.${c} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${target[0]} AS parent WHERE parent.${target[1]} = child.${c})`);
    }
    return [];
  });
}
