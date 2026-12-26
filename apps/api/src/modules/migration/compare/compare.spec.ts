import type { DbDialect } from '@relatrix/contracts';
import type { ColumnDef, TableDef } from '../sql-builder';
import { compareDesign } from './compare';
import { snapshotOf, type Design } from './design';
import { WRITERS } from './writer';

// That databases accept the SQL is tested in test/integration/evolve.int-spec.ts

const col = (id: string, name: string, dataType: ColumnDef['dataType'], extra: Partial<ColumnDef> = {}): ColumnDef => ({
  id, name, dataType, isPrimaryKey: false, isNullable: true, isUnique: false, isForeignKey: false, defaultValue: null, ...extra,
});
const pk = { isPrimaryKey: true, isNullable: false };
const tbl = (id: string, columns: ColumnDef[]): TableDef => ({ id, name: id, displayName: id, columns });

const shop = (): Design => ({
  tables: [
    tbl('users', [col('u1', 'id', 'SERIAL', pk), col('u2', 'email', 'VARCHAR', { isUnique: true }), col('u3', 'bio', 'TEXT')]),
    tbl('orders', [col('o1', 'id', 'UUID', pk), col('o2', 'user_id', 'INTEGER', { isForeignKey: true }), col('o3', 'at', 'TIMESTAMP')]),
  ],
  relationships: [{ id: 'r', sourceTableId: 'orders', sourceColumnId: 'o2', targetTableId: 'users', targetColumnId: 'u1', onDelete: 'CASCADE' }],
});
const column = (d: Design, id: string): ColumnDef => d.tables.flatMap((t) => t.columns).find((c) => c.id === id)!;

describe.each<DbDialect>(['postgresql', 'mysql'])('compareDesign (%s)', (dialect) => {
  /** From the shop to an edited one, knowing or not knowing the shop came first. */
  const diff = (edit: (d: Design) => void, knowsBase = true) => {
    const next = shop();
    edit(next);
    return compareDesign(next, snapshotOf(shop(), dialect), knowsBase ? shop() : undefined);
  };
  const summaries = (edit: (d: Design) => void, knowsBase = true) => diff(edit, knowsBase).changes.map((c) => `${c.risk}: ${c.summary}`);

  it('finds nothing between a design and itself', () => {
    expect(diff(() => undefined)).toEqual({ changes: [], notes: [], statements: [] });
  });

  it('does not change what it is given', () => {
    const [design, database, base] = [shop(), snapshotOf(shop(), dialect), shop()];
    design.tables[0].name = 'people';
    const before = JSON.stringify([design, database, base]);
    compareDesign(design, database, base);
    expect(JSON.stringify([design, database, base])).toBe(before);
  });

  it('knows a rename from a drop only with the applied design', () => {
    const rename = (d: Design) => void (column(d, 'u2').name = 'mail');
    expect(summaries(rename)).toEqual(['safe: Rename email to mail']);
    const blind = diff(rename, false);
    expect(blind.changes.map((c) => c.summary)).toEqual([expect.stringContaining('Add mail'), ]);
    expect(blind.notes).toEqual(['Left alone in users, because they were never in this design: email.']);
  });

  it('never removes what it does not know', () => {
    const strip = (d: Design) => {
      d.relationships = [];
      d.tables.pop();
      column(d, 'u2').isUnique = false;
    };
    expect(summaries(strip, false)).toEqual([]);
    expect(diff(strip, false).statements).toEqual([]);
    expect(summaries(strip)).toEqual(['loses_data: Drop table orders', 'safe: Allow the same email more than once']);
  });

  it('keeps the link when a linked column or table is renamed', () => {
    const { statements } = diff((d) => {
      column(d, 'o2').name = 'customer_id';
      d.tables[0].name = 'customers';
    });
    expect(statements).toHaveLength(2);
    expect(statements.every((s) => s.includes('RENAME'))).toBe(true);
  });

  it('warns about types by what happens to the values', () => {
    const risk = (from: ColumnDef['dataType'], to: ColumnDef['dataType']) => {
      const [before, after] = [shop(), shop()];
      column(before, 'u3').dataType = from;
      column(after, 'u3').dataType = to;
      return compareDesign(after, snapshotOf(before, dialect), before).changes[0]?.risk;
    };
    expect([risk('INTEGER', 'BIGINT'), risk('DATE', 'TIMESTAMP'), risk('UUID', 'TEXT'), risk('BOOLEAN', 'INTEGER')]).toEqual(['safe', 'safe', 'safe', 'safe']);
    expect([risk('BIGINT', 'INTEGER'), risk('TEXT', 'VARCHAR'), risk('VARCHAR', 'DATE'), risk('INTEGER', 'DECIMAL')]).toEqual(Array(4).fill('may_fail'));
    expect([risk('TIMESTAMP', 'DATE'), risk('DECIMAL', 'INTEGER'), risk('INTEGER', 'BOOLEAN')]).toEqual(Array(3).fill('loses_data'));
  });

  it('takes foreign keys off while a key changes, and puts them back', () => {
    const { statements } = diff((d) => {
      column(d, 'u1').dataType = 'BIGINT';
      column(d, 'o2').dataType = 'BIGINT';
    });
    const order = ['DROP (CONSTRAINT|FOREIGN KEY) .fk_', dialect === 'mysql' ? 'MODIFY' : 'TYPE BIGINT', 'ADD CONSTRAINT .fk_'].map((p) => statements.findIndex((s) => new RegExp(p).test(s)));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('gives a new key a name that is free', () => {
    const { statements } = diff((d) => {
      column(d, 'u2').name = 'mail';
      d.tables[0].columns.push(col('u9', 'email', 'VARCHAR', { isUnique: true }));
    });
    expect(statements.join('\n')).toContain('uq_users_email_2');
  });

  it('quotes names and text', () => {
    const { statements } = diff((d) => d.tables[0].columns.push(col('u9', 'x', 'VARCHAR', { defaultValue: "o'clock;--" })));
    expect(statements.join('\n')).not.toMatch(/DEFAULT o'clock/);
    expect(statements.join('\n')).toContain("DEFAULT 'o''clock;--'");
  });

  it('wraps the script so that it fails early and, in PostgreSQL, as a whole', () => {
    const script = WRITERS[dialect].script(['X;']);
    expect(script).toMatch(dialect === 'postgresql' ? /^BEGIN;[\s\S]*lock_timeout[\s\S]*X;\nCOMMIT;$/ : /STRICT_ALL_TABLES[\s\S]*lock_wait_timeout[\s\S]*X;$/);
  });
});
