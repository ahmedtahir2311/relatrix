import { buildPostgresSQL, buildTableStatement as pgBuildTable, pgDefault } from './postgres.builder';
import { buildMysqlSQL, buildTableStatement as myBuildTable, mysqlDefault } from './mysql.builder';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import type { BuildOptions } from './options';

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


/** What a column gets when no value is given, as SQL. */
export function defaultSql(col: ColumnDef, dialect: BuildOptions['dialect']): string | null {
  if (col.dataType === 'SERIAL') return null;
  return dialect === 'postgresql' ? pgDefault(col) : mysqlDefault(col);
}
