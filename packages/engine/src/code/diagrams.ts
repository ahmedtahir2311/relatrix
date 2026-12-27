import type { DbDialect, OnDeleteAction } from '@relatrix/contracts';
import type { ColumnDef, Design, RelationshipDef } from '../types';
import { isSingle, keysOf } from './links';
import { parseDefault } from './names';

/** Both ends of every relationship. A diagram can draw any, also one no model could hold. */
function drawn(design: Design) {
  return design.relationships.flatMap((r: RelationshipDef) => {
    const child = design.tables.find((t) => t.id === r.sourceTableId);
    const parent = design.tables.find((t) => t.id === r.targetTableId);
    const from = child?.columns.find((c) => c.id === r.sourceColumnId);
    const to = parent?.columns.find((c) => c.id === r.targetColumnId);
    return child && parent && from && to ? [{ child, parent, from, to, r, single: isSingle(child, from) }] : [];
  });
}

// ── DBML ─────────────────────────────────────────────────────────────────────

const DBML_ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'cascade', SET_NULL: 'set null', RESTRICT: 'restrict', NO_ACTION: 'no action' };

function dbmlType(c: ColumnDef, pg: boolean): string {
  switch (c.dataType) {
    case 'VARCHAR': return 'varchar(255)';
    case 'DECIMAL': return 'decimal(10,2)';
    case 'TIMESTAMP': return pg ? 'timestamptz' : 'datetime';
    case 'UUID': return pg ? 'uuid' : 'varchar(36)';
    case 'SERIAL': return 'integer';
    case 'JSON': return pg ? 'jsonb' : 'json';
    default: return c.dataType.toLowerCase();
  }
}

function dbmlDefault(c: ColumnDef): string {
  const parsed = c.dataType === 'SERIAL' ? null : parseDefault(c.defaultValue);
  if (!parsed) return '';
  if ('sql' in parsed) return `default: \`${parsed.sql.replace(/`/g, "'")}\``;
  return `default: ${typeof parsed.value === 'string' ? `'${parsed.value.replace(/[\\']/g, '\\$&')}'` : parsed.value}`;
}

/** For dbdiagram.io and the tools around it. */
export function dbmlSchema(design: Design, dialect: DbDialect): string {
  const tables = design.tables.map((t) => {
    const key = keysOf(t);
    const lines = t.columns.map((c) => {
      const isKey = c.isPrimaryKey && key.length === 1;
      const settings = [isKey && 'pk', c.dataType === 'SERIAL' && 'increment', !isKey && (!c.isNullable || c.isPrimaryKey) && 'not null', c.isUnique && !isKey && 'unique', dbmlDefault(c)].filter(Boolean);
      return `  "${c.name}" ${dbmlType(c, dialect === 'postgresql')}${settings.length > 0 ? ` [${settings.join(', ')}]` : ''}`;
    });
    if (key.length > 1) lines.push('', '  indexes {', `    (${key.map((c) => `"${c.name}"`).join(', ')}) [pk]`, '  }');
    return `Table "${t.name}" {\n${lines.join('\n')}\n}`;
  });
  const refs = drawn(design).map(({ child, from, parent, to, r, single }) => `Ref: "${child.name}"."${from.name}" ${single ? '-' : '>'} "${parent.name}"."${to.name}" [delete: ${DBML_ON_DELETE[r.onDelete ?? 'NO_ACTION']}]`);
  return [...tables, ...(refs.length > 0 ? [refs.join('\n')] : [])].join('\n\n') + '\n';
}

// ── Mermaid ──────────────────────────────────────────────────────────────────

/** GitHub and many wikis draw this where it stands in a ```mermaid block. */
export function mermaidDiagram(design: Design): string {
  const links = drawn(design);
  const linked = new Set(links.map((l) => l.from.id));
  const tables = design.tables.map((t) => {
    const single = keysOf(t).length === 1;
    const lines = t.columns.map((c) => {
      const marks = [c.isPrimaryKey && 'PK', linked.has(c.id) && 'FK', c.isUnique && !(c.isPrimaryKey && single) && 'UK'].filter(Boolean);
      return `        ${c.dataType.toLowerCase()} ${c.name}${marks.length > 0 ? ` ${marks.join(', ')}` : ''}`;
    });
    return lines.length > 0 ? `    ${t.name} {\n${lines.join('\n')}\n    }` : `    ${t.name}`;
  });
  const lines = links.map(({ parent, child, from, r, single }) => {
    const one = from.isNullable && !from.isPrimaryKey ? '|o' : '||';
    const least = (r.minCardinality ?? 0) > 0;
    return `    ${parent.name} ${one}--${single ? (least ? '||' : 'o|') : least ? '|{' : 'o{'} ${child.name} : ${from.name}`;
  });
  return ['erDiagram', ...tables, ...lines].join('\n') + '\n';
}
