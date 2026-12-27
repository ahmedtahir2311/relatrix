import type { DbDialect, OnDeleteAction } from '@relatrix/contracts';
import type { ColumnDef, Design } from '../types';
import { isSingle, keysOf, linkName, linksOf } from './links';
import { defaultSql } from '../sql';
import { camel, claim, pascal, uniqueNames } from './names';

const ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'CASCADE', SET_NULL: 'SET NULL', RESTRICT: 'RESTRICT', NO_ACTION: 'NO ACTION' };

/** Names the file imports or TypeScript has, which a class would hide. */
const RESERVED = ['Column', 'Entity', 'Generated', 'JoinColumn', 'ManyToOne', 'OneToMany', 'OneToOne', 'PrimaryColumn', 'PrimaryGeneratedColumn', 'Relation', 'Date', 'Object', 'String', 'Number', 'Boolean', 'Record'];

// Numbers too large or too exact for JavaScript's own arrive as text
const TS_TYPES: Record<ColumnDef['dataType'], string> = {
  VARCHAR: 'string', TEXT: 'string', INTEGER: 'number', BIGINT: 'string', DECIMAL: 'string', BOOLEAN: 'boolean',
  TIMESTAMP: 'Date', DATE: 'string', UUID: 'string', SERIAL: 'number', JSON: 'unknown',
};

function columnType(c: ColumnDef, pg: boolean): string {
  switch (c.dataType) {
    case 'VARCHAR': return "type: 'varchar', length: 255";
    // MySQL can't index TEXT, so Relatrix makes such a column a VARCHAR
    case 'TEXT': return pg || !(c.isPrimaryKey || c.isUnique || c.isForeignKey) ? "type: 'text'" : "type: 'varchar', length: 255";
    case 'INTEGER': case 'SERIAL': return "type: 'int'";
    case 'BIGINT': return "type: 'bigint'";
    case 'DECIMAL': return "type: 'decimal', precision: 10, scale: 2";
    case 'BOOLEAN': return "type: 'boolean'";
    case 'TIMESTAMP': return pg ? "type: 'timestamptz'" : "type: 'datetime'";
    case 'DATE': return "type: 'date'";
    case 'UUID': return pg ? "type: 'uuid'" : "type: 'varchar', length: 36";
    case 'JSON': return pg ? "type: 'jsonb'" : "type: 'json'";
  }
}

function defaultOf(c: ColumnDef, pg: boolean): string {
  const sql = defaultSql(c, pg ? 'postgresql' : 'mysql');
  return sql ? `default: () => ${JSON.stringify(sql)}` : '';
}

/** TypeORM entities for a design, in one file. */
export function typeormEntities(design: Design, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  const classes = uniqueNames(design.tables, (t) => pascal(t.name), RESERVED);
  const fields = new Map(design.tables.flatMap((t) => [...uniqueNames(t.columns, (c) => camel(c.name))]));
  const taken = new Map(design.tables.map((t) => [t.id, new Set(t.columns.map((c) => fields.get(c.id)!))]));
  // Each side of a link names the field on the other
  const links = linksOf(design).map((l) => ({ ...l, up: claim(taken.get(l.child.id)!, camel(linkName(l))), down: claim(taken.get(l.parent.id)!, camel(l.child.name)), single: isSingle(l.child, l.from) }));
  const used = new Set(['Entity']);
  const use = (name: string): string => {
    used.add(name);
    return name;
  };

  const entities = design.tables.map((t) => {
    const singleKey = keysOf(t).length === 1;
    const parts = t.columns.map((c) => {
      const field = fields.get(c.id)!;
      const name = field === c.name ? '' : `name: '${c.name}'`;
      const nullable = c.isNullable && !c.isPrimaryKey;
      const unique = c.isUnique && !(c.isPrimaryKey && singleKey);
      const options = (...list: string[]): string => {
        const set = list.filter(Boolean);
        return set.length > 0 ? `{ ${set.join(', ')} }` : '';
      };
      let decorator: string;
      if (c.isPrimaryKey && c.dataType === 'SERIAL') decorator = `@${use('PrimaryGeneratedColumn')}(${options(name)})`;
      else if (c.isPrimaryKey && c.dataType === 'UUID' && singleKey && !c.isForeignKey && pg && !c.defaultValue) decorator = `@${use('PrimaryGeneratedColumn')}('uuid'${name ? `, ${options(name)}` : ''})`;
      else decorator = `@${use(c.isPrimaryKey ? 'PrimaryColumn' : 'Column')}(${options(name, columnType(c, pg), nullable ? 'nullable: true' : '', unique ? 'unique: true' : '', defaultOf(c, pg))})`;
      if (!c.isPrimaryKey && c.dataType === 'SERIAL') decorator += `\n  @${use('Generated')}('increment')`;
      return `  ${decorator}\n  ${field}!: ${TS_TYPES[c.dataType]}${nullable && c.dataType !== 'JSON' ? ' | null' : ''};`;
    });
    for (const l of links.filter((x) => x.child === t)) {
      const other = classes.get(l.parent.id)!;
      const optional = l.from.isNullable && !l.from.isPrimaryKey;
      parts.push([
        `  @${use(l.single ? 'OneToOne' : 'ManyToOne')}(() => ${other}, (other) => other.${l.down}, { onDelete: '${ON_DELETE[l.onDelete]}'${optional ? '' : ', nullable: false'} })`,
        `  @${use('JoinColumn')}({ name: '${l.from.name}', referencedColumnName: '${fields.get(l.to.id)}' })`,
        // Relation<> keeps two classes that name each other from needing each other to load
        `  ${l.up}!: ${use('Relation')}<${other}>${optional ? ' | null' : ''};`,
      ].join('\n'));
    }
    for (const l of links.filter((x) => x.parent === t)) {
      const other = classes.get(l.child.id)!;
      parts.push(`  @${use(l.single ? 'OneToOne' : 'OneToMany')}(() => ${other}, (other) => other.${l.up})\n  ${l.down}!: ${use('Relation')}<${other}${l.single ? '> | null' : '[]>'};`);
    }
    return `@Entity('${t.name}')\nexport class ${classes.get(t.id)} {\n${parts.join('\n\n')}\n}`;
  });
  const imports = [...used].sort().map((n) => (n === 'Relation' ? 'type Relation' : n));
  return `import { ${imports.join(', ')} } from 'typeorm';\n\n${entities.join('\n\n')}\n`;
}
