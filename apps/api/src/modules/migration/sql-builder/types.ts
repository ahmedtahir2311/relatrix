export type DataType =
  | 'VARCHAR' | 'TEXT' | 'INTEGER' | 'BIGINT' | 'DECIMAL'
  | 'BOOLEAN' | 'TIMESTAMP' | 'DATE' | 'UUID' | 'SERIAL' | 'JSON';

export interface ColumnDef {
  id: string;
  name: string;
  dataType: DataType;
  isPrimaryKey: boolean;
  isNullable: boolean;
  isUnique: boolean;
  isForeignKey: boolean;
  defaultValue: string | null;
  /** MySQL: the exact type of the key this column references, which it must repeat. */
  nativeType?: string;
}

export interface TableDef {
  id: string;
  name: string;
  displayName: string;
  columns: ColumnDef[];
}

export interface RelationshipDef {
  id: string;
  sourceTableId: string;
  sourceColumnId: string;
  targetTableId: string;
  targetColumnId: string;
  onDelete: 'CASCADE' | 'SET_NULL' | 'RESTRICT' | 'NO_ACTION';
}

export interface BuildOptions {
  /** safe = CREATE IF NOT EXISTS; replace = DROP … CASCADE then CREATE */
  mode: 'safe' | 'replace';
  schemaName: string;
  dialect: 'postgresql' | 'mysql';
}

/** Text for a `--` comment. A line break would end it and turn the rest into SQL. */
export function commentText(text: string): string {
  return text.replace(/[\r\n\u2028\u2029]+/g, ' ');
}
