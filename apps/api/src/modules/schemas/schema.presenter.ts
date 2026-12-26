import type { Column, Relationship, Schema, SchemaSummary, SchemaVersion, Table } from '@relatrix/contracts';
import type {
  Column as ColumnRow,
  Relationship as RelationshipRow,
  Schema as SchemaRow,
  SchemaVersion as SchemaVersionRow,
  Table as TableRow,
} from '../../database/schema';
import { toIso } from '../../common/utils/dates';

export type FullSchemaRow = SchemaRow & {
  tables: (TableRow & { columns: ColumnRow[] })[];
  relationships: RelationshipRow[];
};

export type SchemaSummaryRow = Pick<
  SchemaRow,
  'id' | 'name' | 'description' | 'version' | 'createdAt' | 'updatedAt'
> & { tableCount: number; relationshipCount: number };

export function toColumn(row: ColumnRow): Column {
  return {
    id: row.id,
    tableId: row.tableId,
    name: row.name,
    dataType: row.dataType,
    isPrimaryKey: row.isPrimaryKey,
    isNullable: row.isNullable,
    isUnique: row.isUnique,
    isForeignKey: row.isForeignKey,
    defaultValue: row.defaultValue,
    fakerProvider: row.fakerProvider,
    position: row.position,
  };
}

export function toTable(row: TableRow & { columns: ColumnRow[] }): Table {
  return {
    id: row.id,
    schemaId: row.schemaId,
    name: row.name,
    displayName: row.displayName,
    color: row.color,
    positionX: row.positionX,
    positionY: row.positionY,
    columns: row.columns.map(toColumn),
  };
}

export function toRelationship(row: RelationshipRow): Relationship {
  return {
    id: row.id,
    schemaId: row.schemaId,
    sourceTableId: row.sourceTableId,
    sourceColumnId: row.sourceColumnId,
    targetTableId: row.targetTableId,
    targetColumnId: row.targetColumnId,
    relationshipType: row.relationshipType,
    minCardinality: row.minCardinality,
    maxCardinality: row.maxCardinality,
    onDelete: row.onDelete,
  };
}

export function toSchema(row: FullSchemaRow): Schema {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    tables: row.tables.map(toTable),
    relationships: row.relationships.map(toRelationship),
  };
}

export function toSchemaSummary(row: SchemaSummaryRow): SchemaSummary {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    tableCount: row.tableCount,
    relationshipCount: row.relationshipCount,
  };
}

/** Leaves out the design and the key of the database it matched. */
export function toSchemaVersion(
  row: Pick<SchemaVersionRow, 'id' | 'version' | 'reason' | 'label' | 'createdAt'> & { tableCount: number },
): SchemaVersion {
  return {
    id: row.id,
    version: row.version,
    reason: row.reason,
    label: row.label,
    tableCount: row.tableCount,
    createdAt: toIso(row.createdAt),
  };
}
