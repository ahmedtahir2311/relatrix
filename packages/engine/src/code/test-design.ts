import type { ColumnDef, Design, RelationshipDef, TableDef } from '../types';

// A design with what makes models hard to write: a key over two columns, a table
// that points at itself, two links to one table, a ring, and names languages keep.

function column(table: string, name: string, dataType: ColumnDef['dataType'], more: Partial<ColumnDef> = {}): ColumnDef {
  return { id: `${table}.${name}`, name, dataType, isPrimaryKey: false, isNullable: false, isUnique: false, isForeignKey: false, defaultValue: null, ...more };
}

function table(name: string, ...columns: Array<[string, ColumnDef['dataType'], Partial<ColumnDef>?]>): TableDef {
  return { id: name, name, displayName: name, columns: columns.map(([n, type, more]) => column(name, n, type, more)) };
}

const link = (from: string, to: string, onDelete: RelationshipDef['onDelete'] = 'CASCADE'): RelationshipDef => ({
  id: `${from}>${to}`, sourceTableId: from.split('.')[0], sourceColumnId: from, targetTableId: to.split('.')[0], targetColumnId: to, onDelete,
});

const key = { isPrimaryKey: true };
const fk = { isForeignKey: true };
const optional = { isForeignKey: true, isNullable: true };

export const hardDesign: Design = {
  tables: [
    table('customers', ['id', 'SERIAL', key], ['email', 'VARCHAR', { isUnique: true }], ['full_name', 'TEXT', { isNullable: true }], ['is_active', 'BOOLEAN', { defaultValue: 'true' }], ['created_at', 'TIMESTAMP'], ['updated_at', 'TIMESTAMP', { defaultValue: 'NOW()' }], ['favourite_id', 'UUID', optional]),
    table('products', ['id', 'UUID', key], ['class', 'VARCHAR', { defaultValue: "'it''s new'" }], ['metadata', 'JSON', { isNullable: true }], ['price', 'DECIMAL', { defaultValue: '9.99' }], ['made_on', 'DATE', { isNullable: true }], ['views', 'BIGINT', { defaultValue: '0' }], ['code', 'TEXT', { defaultValue: "upper('ab')" }]),
    table('orders', ['id', 'SERIAL', key], ['buyer_id', 'INTEGER', fk], ['gift_to_id', 'INTEGER', optional], ['status', 'VARCHAR', { defaultValue: "'new'" }], ['placed_at', 'TIMESTAMP', { defaultValue: 'CURRENT_TIMESTAMP' }]),
    table('order_items', ['order_id', 'INTEGER', { ...key, ...fk }], ['product_id', 'UUID', { ...key, ...fk }], ['quantity', 'INTEGER', { defaultValue: '1' }]),
    table('profiles', ['customer_id', 'INTEGER', { ...key, ...fk }], ['bio', 'TEXT', { isNullable: true }]),
    table('categories', ['id', 'INTEGER', key], ['parent_id', 'INTEGER', optional], ['text', 'TEXT']),
    table('list', ['slug', 'VARCHAR', key], ['owner_email', 'VARCHAR', { isForeignKey: true }]),
  ],
  relationships: [
    link('customers.favourite_id', 'products.id', 'SET_NULL'),
    link('orders.buyer_id', 'customers.id', 'RESTRICT'),
    link('orders.gift_to_id', 'customers.id', 'SET_NULL'),
    link('order_items.order_id', 'orders.id'),
    link('order_items.product_id', 'products.id', 'NO_ACTION'),
    link('profiles.customer_id', 'customers.id'),
    link('categories.parent_id', 'categories.id', 'SET_NULL'),
    link('list.owner_email', 'customers.email'),
  ],
};
// A ring: customers → list → customers
hardDesign.tables[0].columns.push(column('customers', 'main_list', 'VARCHAR', optional));
hardDesign.relationships.push(link('customers.main_list', 'list.slug', 'SET_NULL'));
