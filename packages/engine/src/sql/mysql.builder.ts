import type { DataType } from '@relatrix/contracts';
import type { ColumnDef, RelationshipDef, TableDef } from '../types';
import { commentText, type BuildOptions } from './options';
import { topologicalSortTables } from '../topological-sort';

const MYSQL_TYPE_MAP: Record<DataType, string> = {
  VARCHAR: 'VARCHAR(255)',
  TEXT: 'TEXT',
  INTEGER: 'INT',
  BIGINT: 'BIGINT',
  DECIMAL: 'DECIMAL(10,2)',
  BOOLEAN: 'BOOLEAN',
  TIMESTAMP: 'DATETIME',
  DATE: 'DATE',
  UUID: 'VARCHAR(36)',
  SERIAL: 'INT',
  JSON: 'JSON',
};

/** Quotes an identifier, doubling any ` inside it so it can't end the quote. */
export function q(id: string): string {
  return `\`${id.replace(/`/g, '``')}\``;
}

/** A string literal. */
function text(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

export function trunc(name: string, max = 64): string {
  return name.length <= max ? name : name.slice(0, max);
}

/** MySQL cannot index a TEXT column without a length, so an indexed one becomes a VARCHAR. */
export function mysqlType(col: ColumnDef): string {
  if (col.nativeType) return col.nativeType;
  const indexed = col.isPrimaryKey || col.isUnique || col.isForeignKey;
  return MYSQL_TYPE_MAP[indexed && col.dataType === 'TEXT' ? 'VARCHAR' : col.dataType] ?? 'TEXT';
}

export function mysqlDefault(col: ColumnDef): string | null {
  // Numbered by AUTO_INCREMENT, which allows no default
  if (col.dataType === 'SERIAL') return null;
  if (col.defaultValue) {
    if (/^gen_random_uuid\(\)$/i.test(col.defaultValue)) return '(UUID())';
    const literal = formatLiteral(col.defaultValue);
    if (/^(now|current_timestamp)(\(\))?$/i.test(col.defaultValue)) return col.defaultValue;
    // TEXT and JSON take a default only as an expression, and any other
    // expression needs the parentheses too (MySQL 8.0.13+)
    const isExpression = literal === col.defaultValue && /[()\s]/.test(literal) && !/^['(]/.test(literal);
    const needsExpression = ['TEXT', 'JSON'].includes(mysqlType(col)) && !literal.startsWith('(');
    return isExpression || needsExpression ? `(${literal})` : literal;
  }
  if (col.dataType === 'TIMESTAMP') return 'NOW()';
  return null;
}

function formatLiteral(val: string): string {
  if (/^-?\d+(\.\d+)?$/.test(val)) return val;
  if (/^'([^']|'')*'$/.test(val)) return val; // already quoted
  if (/^(true|false|null)$/i.test(val)) return val.toUpperCase();
  if (/[\(\)\s]/.test(val)) return val;
  return `'${val.replace(/'/g, "''")}'`;
}

export function buildColumn(col: ColumnDef): string {
  const type = mysqlType(col);
  const autoIncrement = col.dataType === 'SERIAL' ? ' AUTO_INCREMENT' : '';
  const notNull = col.isPrimaryKey || !col.isNullable ? ' NOT NULL' : '';
  const def = mysqlDefault(col);
  const defaultClause = def ? ` DEFAULT ${def}` : '';
  return `  ${q(col.name)} ${type}${notNull}${autoIncrement}${defaultClause}`;
}

function buildTableConstraints(table: TableDef): string[] {
  const constraints: string[] = [];
  const pkCols = table.columns.filter((c) => c.isPrimaryKey);
  if (pkCols.length > 0) {
    const cols = pkCols.map((c) => q(c.name)).join(', ');
    constraints.push(`  CONSTRAINT ${q(trunc(`pk_${table.name}`))} PRIMARY KEY (${cols})`);
  }
  for (const col of table.columns) {
    // An AUTO_INCREMENT column must be a key
    if ((col.isUnique || col.dataType === 'SERIAL') && !col.isPrimaryKey) {
      constraints.push(
        `  CONSTRAINT ${q(trunc(`uq_${table.name}_${col.name}`))} UNIQUE (${q(col.name)})`,
      );
    }
  }
  return constraints;
}

export function buildTableStatement(table: TableDef, ifNotExists: boolean, collation = 'utf8mb4_unicode_ci'): string {
  const defs = [...table.columns.map(buildColumn), ...buildTableConstraints(table)];
  const keyword = ifNotExists ? 'IF NOT EXISTS ' : '';
  return (
    `CREATE TABLE ${keyword}${q(table.name)} (\n${defs.join(',\n')}\n)` +
    ` ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=${collation};`
  );
}

/**
 * Wraps a statement that has no IF NOT EXISTS in MySQL, so running the script
 * again skips it. `existing` is a query that finds what the statement creates.
 */
function unlessExists(existing: string, statement: string): string {
  const quoted = statement.replace(/\\/g, '\\\\').replace(/'/g, "''");
  return (
    `SET @relatrix_sql = IF(EXISTS(${existing}), 'DO 0',\n'${quoted}');\n` +
    `PREPARE relatrix_stmt FROM @relatrix_sql;\n` +
    `EXECUTE relatrix_stmt;\n` +
    `DEALLOCATE PREPARE relatrix_stmt;`
  );
}

function buildFkConstraint(
  tables: Map<string, TableDef>,
  rel: RelationshipDef,
  ifNotExists: boolean,
): string | null {
  const srcTable = tables.get(rel.sourceTableId);
  const tgtTable = tables.get(rel.targetTableId);
  if (!srcTable || !tgtTable) return null;

  const srcCol = srcTable.columns.find((c) => c.id === rel.sourceColumnId);
  const tgtCol = tgtTable.columns.find((c) => c.id === rel.targetColumnId);
  if (!srcCol || !tgtCol) return null;

  const constraintName = trunc(`fk_${srcTable.name}_${srcCol.name}`);
  const onDelete = (rel.onDelete ?? 'NO_ACTION').replace('_', ' ');

  const statement =
    `ALTER TABLE ${q(srcTable.name)}\n` +
    `  ADD CONSTRAINT ${q(constraintName)}\n` +
    `  FOREIGN KEY (${q(srcCol.name)}) REFERENCES ${q(tgtTable.name)} (${q(tgtCol.name)})\n` +
    `  ON DELETE ${onDelete};`;
  if (!ifNotExists) return statement;
  return unlessExists(
    `SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()` +
      ` AND TABLE_NAME = ${text(srcTable.name)} AND CONSTRAINT_NAME = ${text(constraintName)}`,
    statement,
  );
}

function buildIndex(tables: Map<string, TableDef>, rel: RelationshipDef, ifNotExists: boolean): string | null {
  const srcTable = tables.get(rel.sourceTableId);
  if (!srcTable) return null;
  const srcCol = srcTable.columns.find((c) => c.id === rel.sourceColumnId);
  if (!srcCol) return null;

  const indexName = trunc(`idx_${srcTable.name}_${srcCol.name}`);
  const statement = `CREATE INDEX ${q(indexName)} ON ${q(srcTable.name)} (${q(srcCol.name)});`;
  if (!ifNotExists) return statement;
  return unlessExists(
    `SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()` +
      ` AND TABLE_NAME = ${text(srcTable.name)} AND INDEX_NAME = ${text(indexName)}`,
    statement,
  );
}

export function buildMysqlSQL(
  tables: TableDef[],
  relationships: RelationshipDef[],
  options: BuildOptions,
): string {
  const sorted = topologicalSortTables(tables, relationships);
  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const ifNotExists = options.mode === 'safe';
  const parts: string[] = [
    `-- Generated by Relatrix Migration Engine`,
    `-- Schema: ${commentText(options.schemaName)}`,
    `-- Dialect: MySQL`,
    `-- Mode: ${options.mode}`,
    `-- Generated at: ${new Date().toISOString()}`,
  ];

  if (options.mode === 'replace') {
    parts.push('');
    parts.push('SET FOREIGN_KEY_CHECKS = 0;');
    parts.push('');
    parts.push('-- ── Drop existing tables ──────────────────────────────────────────────────');
    for (const table of [...sorted].reverse()) {
      parts.push(`DROP TABLE IF EXISTS ${q(table.name)};`);
    }
    parts.push('');
    parts.push('SET FOREIGN_KEY_CHECKS = 1;');
  }

  parts.push('');
  parts.push('-- ── Table definitions ─────────────────────────────────────────────────────');
  for (const table of sorted) {
    parts.push('');
    parts.push(`-- ${commentText(table.displayName)}`);
    parts.push(buildTableStatement(table, ifNotExists));
  }

  const fkStatements = relationships
    .map((r) => buildFkConstraint(tableMap, r, ifNotExists))
    .filter((s): s is string => s !== null);

  if (fkStatements.length > 0) {
    parts.push('');
    parts.push('-- ── Foreign key constraints ───────────────────────────────────────────────');
    parts.push('');
    parts.push(...fkStatements);
  }

  const indexStatements = [
    ...new Set(
      relationships
        .map((r) => buildIndex(tableMap, r, ifNotExists))
        .filter((s): s is string => s !== null),
    ),
  ];

  if (indexStatements.length > 0) {
    parts.push('');
    parts.push('-- ── Indexes ───────────────────────────────────────────────────────────────');
    parts.push('');
    parts.push(...indexStatements);
  }

  return parts.join('\n');
}
