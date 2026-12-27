import type { DataType, OnDeleteAction, RelationshipType } from '@relatrix/contracts';

// A design as the engine needs it. Schema rows, kept versions and recipes all
// have these fields, so each can be passed as it is.

export interface ColumnDef {
  id: string;
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue: string | null;
  fakerProvider?: string | null;
  position?: number;
  /** MySQL: the exact type of the key this column references, which it must repeat. */
  nativeType?: string;
}

export interface TableDef {
  id: string;
  name: string;
  displayName: string;
  columns: ColumnDef[];
}

/** `source` is the child, which holds the foreign key. */
export interface RelationshipDef {
  id?: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDelete?: OnDeleteAction;
  relationshipType?: RelationshipType;
  minCardinality?: number;
  maxCardinality?: number;
}

export interface Design {
  tables: TableDef[];
  relationships: RelationshipDef[];
}
