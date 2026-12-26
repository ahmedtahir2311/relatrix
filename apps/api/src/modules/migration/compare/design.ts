import type { DbDialect } from '@relatrix/contracts';
import type { DbSnapshot } from '../../../integrations/target-db/db-snapshot';
import type { RelationshipDef, TableDef } from '../sql-builder';
import { WRITERS } from './writer';

export interface Design {
  tables: TableDef[];
  relationships: RelationshipDef[];
}

/** Takes a schema row, or a version of one, which have the same fields. */
export function toDesign(schema: Design): Design {
  return {
    tables: schema.tables.map((t) => ({
      id: t.id,
      name: t.name,
      displayName: t.displayName,
      columns: t.columns.map((c) => ({
        id: c.id,
        name: c.name,
        dataType: c.dataType,
        isPrimaryKey: c.isPrimaryKey,
        isNullable: c.isNullable,
        isUnique: c.isUnique,
        isForeignKey: c.isForeignKey,
        defaultValue: c.defaultValue,
      })),
    })),
    relationships: schema.relationships.map((r) => ({
      id: r.id,
      sourceTableId: r.sourceTableId,
      sourceColumnId: r.sourceColumnId,
      targetTableId: r.targetTableId,
      targetColumnId: r.targetColumnId,
      onDelete: r.onDelete,
    })),
  };
}

/** The database a design would make, for comparing two designs. */
export function snapshotOf(design: Design, dialect: DbDialect): DbSnapshot {
  const w = WRITERS[dialect];
  const tables = new Map(design.tables.map((t) => [t.id, t]));
  return {
    dialect,
    tables: design.tables.map((t) => {
      const primary = t.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
      const links = design.relationships.filter((r) => r.sourceTableId === t.id).flatMap((r) => {
        const from = t.columns.find((c) => c.id === r.sourceColumnId);
        const target = tables.get(r.targetTableId);
        const to = target?.columns.find((c) => c.id === r.targetColumnId);
        return from && target && to ? [{ from: from.name, table: target.name, to: to.name, onDelete: r.onDelete }] : [];
      });
      return {
        name: t.name,
        columns: t.columns.map((c) => ({
          name: c.name,
          type: w.typeOf(c),
          // An indexed TEXT is a VARCHAR in MySQL
          dataTypes: c.dataType === 'SERIAL' ? ['SERIAL', 'INTEGER'] : w.typeOf(c).startsWith('VARCHAR(255)') && c.dataType === 'TEXT' ? ['VARCHAR', 'TEXT'] : [c.dataType],
          isNullable: c.isNullable && !c.isPrimaryKey && c.dataType !== 'SERIAL',
          defaultValue: c.defaultValue || w.defaultOf(c),
          autoIncrement: c.dataType === 'SERIAL',
          generated: false,
          attributes: '',
          collation: null,
        })),
        primaryKey: primary.length > 0 ? { name: w.fit(`pk_${t.name}`), columns: primary, isConstraint: true } : null,
        uniques: t.columns
          .filter((c) => !c.isPrimaryKey && (c.isUnique || (dialect === 'mysql' && c.dataType === 'SERIAL')))
          .map((c) => ({ name: w.fit(`uq_${t.name}_${c.name}`), columns: [c.name], isConstraint: true })),
        indexes: links.map((l) => ({ name: w.fit(`idx_${t.name}_${l.from}`), columns: [l.from], isConstraint: false })),
        foreignKeys: links.map((l) => ({
          name: w.fit(`fk_${t.name}_${l.from}`), columns: [l.from], refTable: l.table, refColumns: [l.to], onDelete: l.onDelete, setsDefault: false,
        })),
      };
    }),
  };
}
