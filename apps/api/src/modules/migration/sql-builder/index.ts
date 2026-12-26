import { buildPostgresSQL, buildTableStatement as pgBuildTable } from './postgres.builder';
import { buildMysqlSQL, buildTableStatement as myBuildTable } from './mysql.builder';
import type { TableDef, RelationshipDef, BuildOptions } from './types';

export function buildSQL(
  tables: TableDef[],
  relationships: RelationshipDef[],
  options: BuildOptions,
): string {
  switch (options.dialect) {
    case 'postgresql':
      return buildPostgresSQL(tables, relationships, options);
    case 'mysql':
      return buildMysqlSQL(tables, relationships, options);
  }
}

export function buildTableSql(
  table: TableDef,
  options: Pick<BuildOptions, 'dialect' | 'mode'>,
): string {
  const ifNotExists = options.mode === 'safe';
  switch (options.dialect) {
    case 'postgresql': return pgBuildTable(table, ifNotExists);
    case 'mysql':      return myBuildTable(table, ifNotExists);
  }
}

export { commentText } from './types';
export type { ColumnDef, TableDef, RelationshipDef, BuildOptions } from './types';
