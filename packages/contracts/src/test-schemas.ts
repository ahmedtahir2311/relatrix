import type { Column, Schema, Table } from './schemas';

const column = (table: string, name: string, extra: Partial<Column> = {}): Column => ({
  id: `${table}.${name}`, tableId: table, name, dataType: 'UUID', isPrimaryKey: false, isNullable: false, isUnique: false,
  isForeignKey: false, defaultValue: null, fakerProvider: null, position: 0, ...extra,
});
const table = (name: string, columns: Column[]): Table => ({ id: name, schemaId: 's', name, displayName: name, color: '#6366f1', positionX: 0, positionY: 0, columns });

export const empty = (): Schema => ({ id: 's', name: 'shop', description: null, version: 1, createdAt: '', updatedAt: '', tables: [], relationships: [] });

/** users ← orders. Column IDs are "table.column". */
export const shop = (): Schema => ({
  ...empty(),
  tables: [table('users', [column('users', 'id', { isPrimaryKey: true })]), table('orders', [column('orders', 'id', { isPrimaryKey: true }), column('orders', 'user_id', { isForeignKey: true })])],
  relationships: [{
    id: 'link', schemaId: 's', sourceTableId: 'orders', sourceColumnId: 'orders.user_id', targetTableId: 'users', targetColumnId: 'users.id',
    relationshipType: 'ONE_TO_MANY', minCardinality: 0, maxCardinality: 5, onDelete: 'CASCADE',
  }],
});
