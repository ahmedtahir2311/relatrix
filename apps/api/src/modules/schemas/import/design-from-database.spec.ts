import { replaceSchemaSchema } from '@relatrix/contracts';
import type { DbColumn, DbSnapshot, DbTable } from '../../../integrations/target-db/db-snapshot';
import { designFromDatabase } from './design-from-database';

const column = (name: string, extra: Partial<DbColumn> = {}): DbColumn => ({
  name, type: 'integer', dataTypes: ['INTEGER'], isNullable: true, defaultValue: null, autoIncrement: false, generated: false, attributes: '', collation: null, ...extra,
});
const table = (name: string, columns: DbColumn[], extra: Partial<DbTable> = {}): DbTable => ({
  name, columns, primaryKey: { name: 'pk', columns: ['id'], isConstraint: true }, uniques: [], indexes: [], foreignKeys: [], ...extra,
});
const fk = (columns: string[], refTable: string, refColumns = ['id']) =>
  ({ name: `fk_${columns}`, columns, refTable, refColumns, onDelete: 'SET_NULL' as const, setsDefault: false });
const unique = (...columns: string[]) => ({ name: 'uq', columns, isConstraint: true });
const read = (...tables: DbTable[]) => designFromDatabase({ dialect: 'postgresql', tables } satisfies DbSnapshot);

describe('designFromDatabase', () => {
  it('makes a design the API accepts, with links between its own columns', () => {
    const { notes, ...design } = read(
      table('order_items', [column('id'), column('order_id')], { foreignKeys: [fk(['order_id'], 'orders')] }),
      table('orders', [column('id', { dataTypes: ['SERIAL', 'INTEGER'], autoIncrement: true, isNullable: false })]),
    );
    expect(notes).toEqual([]);
    expect(replaceSchemaSchema.safeParse({ name: 'x', ...design }).success).toBe(true);
    const [items, orders] = design.tables;
    expect(items).toMatchObject({ displayName: 'Order items', columns: [{ isPrimaryKey: true }, { isForeignKey: true }] });
    expect(orders.columns[0].dataType).toBe('SERIAL');
    expect(design.relationships).toMatchObject([
      { sourceTableId: items.id, sourceColumnId: items.columns[1].id, targetTableId: orders.id, targetColumnId: orders.columns[0].id, relationshipType: 'ONE_TO_MANY', onDelete: 'SET_NULL' },
    ]);
    expect(items.positionX).toBeGreaterThan(orders.positionX);
  });

  it('sees a one-to-one link in a unique column or a shared key', () => {
    const { relationships } = read(
      table('users', [column('id')]),
      table('profiles', [column('id')], { foreignKeys: [fk(['id'], 'users')] }),
      table('settings', [column('id'), column('user_id')], { uniques: [unique('user_id')], foreignKeys: [fk(['user_id'], 'users')] }),
      table('members', [column('a'), column('b')], { primaryKey: { name: 'pk', columns: ['a', 'b'], isConstraint: true }, foreignKeys: [fk(['a'], 'users')] }),
    );
    expect(relationships.map((r) => r.relationshipType)).toEqual(['ONE_TO_ONE', 'ONE_TO_ONE', 'ONE_TO_MANY']);
  });

  it('says what it leaves out, and never links to it', () => {
    const { tables, relationships, notes } = read(
      table('odd-name', [column('id')]),
      table('a', [column('id'), column('total', { generated: true }), column('mood', { type: 'mood', dataTypes: [] }), column('x'), column('y')], {
        uniques: [unique('x', 'y')],
        foreignKeys: [fk(['x'], 'odd-name'), fk(['x', 'y'], 'a', ['x', 'y']), fk(['y'], 'a'), fk(['y'], 'a')],
      }),
    );
    expect(tables).toHaveLength(1);
    expect(tables[0].columns.map((c) => [c.name, c.dataType])).toEqual([['id', 'INTEGER'], ['mood', 'TEXT'], ['x', 'INTEGER'], ['y', 'INTEGER']]);
    expect(relationships).toHaveLength(1);
    for (const part of ['odd-name', 'total', 'mood (mood)', 'x + y', 'link to a']) expect(notes.join('\n')).toContain(part);
  });
});
