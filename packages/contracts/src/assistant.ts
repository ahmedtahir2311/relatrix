import { z } from 'zod';
import { DATA_TYPES, ON_DELETE_ACTIONS, canReference, type DataType } from './common';
import { MAX_ROWS_PER_TABLE } from './generation';
import { randomUuid, type NewId } from './ids';
import type { AiProvider } from './integrations';
import { freeSpot, layoutTables } from './layout';
import { FAKER_PROVIDERS_BY_TYPE } from './providers';
import { MAX_PROVIDER_LENGTH, type Column, type DesignRequest, type Schema, type Table } from './schemas';
import { TABLE_COLORS, tableLabel } from './templates';

// ── Requests ─────────────────────────────────────────────────────────────────

/** Body of POST /assistant/draft. */
export const draftSchemaSchema = z.object({
  description: z.string().trim().min(10, 'Say a little more about what it should keep track of').max(2000, 'Max 2000 characters'),
});
export type DraftSchemaRequest = z.input<typeof draftSchemaSchema>;
export type DraftSchemaDto = z.output<typeof draftSchemaSchema>;

/** Body of POST /assistant/suggest. */
export const suggestSchema = z.object({ schemaId: z.uuid('Invalid schema ID') });
export type SuggestRequest = z.input<typeof suggestSchema>;
export type SuggestDto = z.output<typeof suggestSchema>;

// ── What the AI answers with ─────────────────────────────────────────────────
// The provider holds the AI to these shapes, so they stay within what every
// provider supports: every field present, null for "none", no limits. Limits
// and names are dealt with when a draft is put into a design.

export const FAKE_DATA = [...new Set(Object.values(FAKER_PROVIDERS_BY_TYPE).flat())] as [string, ...string[]];

const draftReferenceSchema = z.object({
  table: z.string(),
  column: z.string(),
  minChildren: z.number(),
  maxChildren: z.number(),
  onDelete: z.enum(ON_DELETE_ACTIONS),
});

const fakeDataFields = {
  /** Values to pick from, for text columns with a few possible values. */
  values: z.array(z.string()).nullable(),
  provider: z.enum(FAKE_DATA).nullable(),
};

const draftColumnSchema = z.object({
  name: z.string(),
  dataType: z.enum(DATA_TYPES),
  isPrimaryKey: z.boolean(),
  isRequired: z.boolean(),
  isUnique: z.boolean(),
  defaultValue: z.string().nullable(),
  ...fakeDataFields,
  references: draftReferenceSchema.nullable(),
});

const draftTableSchema = z.object({ name: z.string(), columns: z.array(draftColumnSchema) });

export const aiDraftSchema = z.object({
  name: z.string(),
  description: z.string(),
  tables: z.array(draftTableSchema),
});

const reason = z.string();
export const aiSuggestionsSchema = z.object({
  tables: z.array(z.object({ table: draftTableSchema, reason })),
  columns: z.array(z.object({ table: z.string(), column: draftColumnSchema, reason })),
  primaryKeys: z.array(z.object({ table: z.string(), columns: z.array(z.string()), reason })),
  relationships: z.array(z.object({ table: z.string(), column: z.string(), references: draftReferenceSchema, reason })),
  unique: z.array(z.object({ table: z.string(), column: z.string(), reason })),
  indexes: z.array(z.object({ table: z.string(), columns: z.array(z.string()), reason })),
  fakeData: z.array(z.object({ table: z.string(), column: z.string(), ...fakeDataFields, reason })),
});

export type DraftReference = z.output<typeof draftReferenceSchema>;
export type DraftColumn = z.output<typeof draftColumnSchema>;
export type DraftTable = z.output<typeof draftTableSchema>;
export type AiDraft = z.output<typeof aiDraftSchema>;
export type AiSuggestions = z.output<typeof aiSuggestionsSchema>;

// ── Responses ────────────────────────────────────────────────────────────────

/** POST /assistant/draft. Nothing is saved: send `design` to POST /schemas to keep it. */
export interface SchemaDraft {
  provider: AiProvider;
  name: string;
  description: string;
  design: DesignRequest;
  /** What the AI wrote that a design can't hold, in words. */
  notes: string[];
}

/** What a suggestion does. Tables and columns go by name, so it still fits after other edits. */
export type SuggestedChange =
  | { kind: 'table'; table: DraftTable }
  | { kind: 'column'; table: string; column: DraftColumn }
  | { kind: 'primary_key'; table: string; columns: string[] }
  | { kind: 'relationship'; table: string; column: string; references: DraftReference }
  | { kind: 'unique'; table: string; column: string }
  | { kind: 'fake_data'; table: string; column: string; provider: string }
  /** A design has no place for an index, so this one is SQL to run. */
  | { kind: 'index'; table: string; columns: string[]; sql: string };

export interface Suggestion {
  id: string;
  title: string;
  reason: string;
  change: SuggestedChange;
}

/** POST /assistant/suggest */
export interface SchemaSuggestions {
  provider: AiProvider;
  suggestions: Suggestion[];
}

// ── From a draft to a design ─────────────────────────────────────────────────

export const MAX_DRAFT_TABLES = 40;
const MAX_DRAFT_COLUMNS = 60;

/** customerId, "Customer ID" → customer_id */
export function toIdentifier(text: string): string {
  const name = text
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+/, '')
    .replace(/^(?=\d)/, '_')
    .slice(0, 63)
    .replace(/_+$/, '');
  return name;
}

// The package has no DOM or Node types; both runtimes have this global
declare function structuredClone<T>(value: T): T;

/** Finds a table or column by the name an AI gave, however it wrote it. */
function named<T extends { name: string }>(items: T[], name: string): T | undefined {
  return items.find((x) => x.name === name) ?? items.find((x) => toIdentifier(x.name) === toIdentifier(name));
}

/** The fake data for a column, or null to leave it to the generator. */
export function fakeDataFor(column: Pick<Column, 'dataType' | 'isUnique' | 'isPrimaryKey' | 'isForeignKey'>, from: { values: string[] | null; provider: string | null }): string | null {
  // Keys are made by the generator, and a short list can't fill a unique column
  if (column.isPrimaryKey || column.isForeignKey) return null;
  if (from.values && !column.isUnique && (column.dataType === 'VARCHAR' || column.dataType === 'TEXT')) {
    const values: string[] = [];
    for (const value of from.values.map((v) => v.replace(/[,\s]+/g, ' ').trim()).filter(Boolean)) {
      if (`list:${[...values, value].join(',')}`.length <= MAX_PROVIDER_LENGTH) values.push(value);
    }
    if (values.length > 0) return `list:${values.join(',')}`;
  }
  return from.provider && FAKER_PROVIDERS_BY_TYPE[column.dataType].includes(from.provider) ? from.provider : null;
}

/** Only plain values: a default can also hold SQL, and an AI doesn't get to write that. */
export function safeDefault(value: string | null, dataType: DataType): string | null {
  const text = value?.trim().replace(/^'([^']*)'$/, '$1') ?? '';
  switch (dataType) {
    case 'INTEGER':
    case 'BIGINT':
      return /^-?\d{1,15}$/.test(text) ? text : null;
    case 'DECIMAL':
      return /^-?\d{1,15}(\.\d{1,10})?$/.test(text) ? text : null;
    case 'BOOLEAN':
      return /^(true|false)$/i.test(text) ? text.toLowerCase() : null;
    case 'TIMESTAMP':
      return /^(now\(\)|current_timestamp)$/i.test(text) ? 'now()' : null;
    case 'UUID':
      return /^gen_random_uuid\(\)$/i.test(text) ? 'gen_random_uuid()' : null;
    case 'VARCHAR':
    case 'TEXT':
      return /^[a-z][a-z0-9_-]{0,49}$/i.test(text) && !/^(null|current_\w+|session_user|user)$/i.test(text) ? text : null;
    default:
      return null;
  }
}

function addColumn(table: Table, draft: DraftColumn, newId: NewId): Column | null {
  const name = toIdentifier(draft.name);
  if (!name || named(table.columns, name)) return null;
  const { isPrimaryKey } = draft;
  const column: Column = {
    id: newId(),
    tableId: table.id,
    name,
    // Only a key numbers itself
    dataType: draft.dataType === 'SERIAL' && !isPrimaryKey ? 'INTEGER' : draft.dataType,
    isPrimaryKey,
    isNullable: !isPrimaryKey && !draft.isRequired,
    isUnique: draft.isUnique && !isPrimaryKey,
    isForeignKey: false,
    defaultValue: null,
    fakerProvider: null,
    position: Math.max(-1, ...table.columns.map((c) => c.position)) + 1,
  };
  column.defaultValue = safeDefault(draft.defaultValue, column.dataType);
  column.fakerProvider = fakeDataFor(column, draft);
  table.columns.push(column);
  return column;
}

const keysOf = (table: Table): Column[] => table.columns.filter((c) => c.isPrimaryKey);

/** Makes a column point at another table's key. False when it can't. */
function link(schema: Schema, source: Table, column: Column, to: DraftReference, newId: NewId): boolean {
  const target = named(schema.tables, to.table);
  if (!target || schema.relationships.some((r) => r.sourceColumnId === column.id)) return false;
  const keys = keysOf(target);
  const key = named(keys, to.column) ?? (keys.length === 1 ? keys[0] : undefined);
  if (!key || key === column) return false;
  if (!canReference(column.dataType, key.dataType)) {
    // Other columns may already point at this one with its present type
    if (schema.relationships.some((r) => r.targetColumnId === column.id)) return false;
    column.dataType = key.dataType === 'SERIAL' ? 'INTEGER' : key.dataType;
  }
  // The first row of a table that points at itself has nothing to point at
  if (source === target && !column.isPrimaryKey) column.isNullable = true;
  column.isForeignKey = true;
  column.defaultValue = null;
  column.fakerProvider = null;
  const single = column.isUnique || (column.isPrimaryKey && keysOf(source).length === 1);
  const max = single ? 1 : clamp(Number.isFinite(to.maxChildren) ? to.maxChildren : 10, 1, MAX_ROWS_PER_TABLE);
  schema.relationships.push({
    id: newId(),
    schemaId: schema.id,
    sourceTableId: source.id,
    sourceColumnId: column.id,
    targetTableId: target.id,
    targetColumnId: key.id,
    relationshipType: single ? 'ONE_TO_ONE' : 'ONE_TO_MANY',
    minCardinality: clamp(Number.isFinite(to.minChildren) ? to.minChildren : 0, 0, max),
    maxCardinality: max,
    // A column that always needs a value can't be emptied
    onDelete: to.onDelete === 'SET_NULL' && !column.isNullable ? 'RESTRICT' : to.onDelete,
  });
  return true;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Adds tables to a schema, in place. Gives back what had to be left out, in words. */
function addTables(schema: Schema, drafts: DraftTable[], newId: NewId): string[] {
  const notes: string[] = [];
  const links: Array<{ table: Table; column: Column; to: DraftReference }> = [];
  const room = Math.max(0, MAX_DRAFT_TABLES - schema.tables.length);
  if (drafts.length > room) notes.push(`Only the first ${room} tables were kept.`);
  for (const draft of drafts.slice(0, room)) {
    const name = toIdentifier(draft.name);
    if (!name || draft.columns.length === 0) continue;
    if (named(schema.tables, name)) {
      notes.push(`A second table called ${name} was left out.`);
      continue;
    }
    const table: Table = {
      id: newId(),
      schemaId: schema.id,
      name,
      displayName: tableLabel(name),
      color: TABLE_COLORS[schema.tables.length % TABLE_COLORS.length],
      ...freeSpot(schema.tables, draft.columns.length),
      columns: [],
    };
    for (const c of draft.columns.slice(0, MAX_DRAFT_COLUMNS)) {
      const column = addColumn(table, c, newId);
      if (column && c.references) links.push({ table, column, to: c.references });
    }
    if (table.columns.length === 0) continue;
    if (keysOf(table).length === 0) addKey(table, newId);
    schema.tables.push(table);
  }
  for (const { table, column, to } of links) {
    if (!link(schema, table, column, to, newId)) notes.push(`${table.name}.${column.name} isn’t connected: ${toIdentifier(to.table) || 'its table'} has no key it can point at.`);
  }
  return notes;
}

function addKey(table: Table, newId: NewId): void {
  const id = named(table.columns, 'id');
  if (id) Object.assign(id, { isPrimaryKey: true, isNullable: false, isUnique: false, defaultValue: null, fakerProvider: null });
  else {
    addColumn(table, { name: 'id', dataType: 'SERIAL', isPrimaryKey: true, isRequired: true, isUnique: false, defaultValue: null, values: null, provider: null, references: null }, newId);
    table.columns.unshift(table.columns.pop()!);
    table.columns.forEach((c, position) => (c.position = position));
  }
}

/** Turns what an AI drafted into tables that fit a design, laid out for the canvas. */
export function designFromDraft(tables: DraftTable[], newId: NewId = randomUuid): { design: DesignRequest; notes: string[] } {
  const schema: Schema = { id: '', name: '', description: null, version: 1, createdAt: '', updatedAt: '', tables: [], relationships: [] };
  const notes = addTables(schema, tables, newId);
  return {
    design: {
      tables: layoutTables(schema.tables, schema.relationships).map(({ schemaId: _s, columns, ...t }) => ({ ...t, columns: columns.map(({ tableId: _t, ...c }) => c) })),
      relationships: schema.relationships.map(({ schemaId: _s, ...r }) => r),
    },
    notes,
  };
}

/** The schema with a suggestion in it, or null when it doesn't fit or changes nothing. */
export function applySuggestion(before: Schema, change: SuggestedChange, newId: NewId = randomUuid): Schema | null {
  const schema = structuredClone(before);
  if (change.kind === 'table') {
    addTables(schema, [change.table], newId);
    return schema.tables.length > before.tables.length ? schema : null;
  }
  const table = named(schema.tables, change.table);
  if (!table || change.kind === 'index') return null;
  switch (change.kind) {
    case 'column': {
      // A second key would change what tells the rows apart
      const column = addColumn(table, { ...change.column, isPrimaryKey: change.column.isPrimaryKey && keysOf(table).length === 0 }, newId);
      if (!column) return null;
      return change.column.references && !link(schema, table, column, change.column.references, newId) ? null : schema;
    }
    case 'primary_key': {
      const columns = change.columns.map((name) => named(table.columns, name));
      if (columns.length === 0 || columns.includes(undefined) || keysOf(table).length > 0) return null;
      for (const c of columns) Object.assign(c!, { isPrimaryKey: true, isNullable: false });
      return schema;
    }
    case 'relationship': {
      const column = named(table.columns, change.column);
      return column && link(schema, table, column, change.references, newId) ? schema : null;
    }
    case 'unique': {
      const column = named(table.columns, change.column);
      if (!column || column.isUnique || (column.isPrimaryKey && keysOf(table).length === 1)) return null;
      column.isUnique = true;
      // A short list can't fill it any more
      if (column.fakerProvider?.startsWith('list:')) column.fakerProvider = null;
      return schema;
    }
    case 'fake_data': {
      const column = named(table.columns, change.column);
      if (!column || column.fakerProvider === change.provider) return null;
      column.fakerProvider = change.provider;
      return schema;
    }
  }
}

/** The columns of a table that a suggestion names, or null when one isn't there. */
export function findColumns(schema: Schema, tableName: string, columnNames: string[]): { table: Table; columns: Column[] } | null {
  const table = named(schema.tables, tableName);
  const columns = columnNames.map((name) => named(table?.columns ?? [], name));
  if (!table || columns.length === 0 || new Set(columns).size !== columns.length || columns.includes(undefined)) return null;
  return { table, columns: columns as Column[] };
}
