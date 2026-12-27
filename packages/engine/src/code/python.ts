import type { DbDialect, OnDeleteAction } from '@relatrix/contracts';
import type { ColumnDef, Design } from '../types';
import { isSingle, keysOf, linkName, linksOf } from './links';
import { defaultSql } from '../sql';
import { isNow } from '../sql/options';
import { claim, parseDefault, pascal, uniqueNames } from './names';

const KEYWORDS = ['False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'];

/** Text as Python reads it. JSON's escapes mean the same there. */
const py = (text: string): string => JSON.stringify(text);

const isUuidMaker = (sql: string): boolean => /^(gen_random_uuid|uuid_generate_v4|uuid)\(\)$/i.test(sql);

// ── SQLAlchemy ───────────────────────────────────────────────────────────────

const SQLALCHEMY_ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'CASCADE', SET_NULL: 'SET NULL', RESTRICT: 'RESTRICT', NO_ACTION: 'NO ACTION' };
const SQLALCHEMY_NAMES = ['BigInteger', 'Boolean', 'Date', 'DateTime', 'ForeignKey', 'Integer', 'JSON', 'JSONB', 'Numeric', 'String', 'Text', 'Uuid'];

/** SQLAlchemy 2 models for a design. */
export function sqlalchemyModels(design: Design, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  const classes = uniqueNames(design.tables, (t) => pascal(t.name), [...KEYWORDS, ...SQLALCHEMY_NAMES, 'Base', 'DeclarativeBase', 'Decimal', 'Mapped', 'Any']);
  // Names a class sees inside itself, so a column of that name would hide them
  const reserved = [...KEYWORDS, 'metadata', 'registry', 'text', 'uuid', 'date', 'datetime', 'relationship', 'mapped_column', 'int', 'str', 'bool', 'list'];
  const fields = new Map(design.tables.flatMap((t) => [...uniqueNames(t.columns, (c) => (reserved.includes(c.name) || c.name.startsWith('__') ? `${c.name.replace(/^_+/, '')}_` : c.name))]));
  const taken = new Map(design.tables.map((t) => [t.id, new Set([...reserved, ...t.columns.map((c) => fields.get(c.id)!)])]));
  const links = linksOf(design).map((l) => ({
    ...l,
    up: claim(taken.get(l.child.id)!, linkName(l), (n) => `${linkName(l)}_${n}`),
    down: claim(taken.get(l.parent.id)!, l.child.name, (n) => `${l.child.name}_${n}`),
    single: isSingle(l.child, l.from),
  }));
  const from = { sqlalchemy: new Set<string>(), orm: new Set(['DeclarativeBase', 'Mapped', 'mapped_column']), standard: new Set<string>(), postgresql: new Set<string>() };

  const typeOf = (c: ColumnDef): [string, string] => {
    const use = (hint: string, name: string, args = ''): [string, string] => {
      from.sqlalchemy.add(name);
      return [hint, `${name}${args}`];
    };
    switch (c.dataType) {
      case 'VARCHAR': return use('str', 'String', '(255)');
      case 'TEXT': return pg || !(c.isPrimaryKey || c.isUnique || c.isForeignKey) ? use('str', 'Text') : use('str', 'String', '(255)');
      case 'INTEGER': case 'SERIAL': return use('int', 'Integer');
      case 'BIGINT': return use('int', 'BigInteger');
      case 'BOOLEAN': return use('bool', 'Boolean');
      case 'DECIMAL':
        from.standard.add('from decimal import Decimal');
        return use('Decimal', 'Numeric', '(10, 2)');
      case 'TIMESTAMP':
        from.standard.add('import datetime');
        return use('datetime.datetime', 'DateTime', pg ? '(timezone=True)' : '');
      case 'DATE':
        from.standard.add('import datetime');
        return use('datetime.date', 'Date');
      case 'UUID':
        if (!pg) return use('str', 'String', '(36)');
        from.standard.add('import uuid');
        return use('uuid.UUID', 'Uuid');
      case 'JSON':
        from.standard.add('from typing import Any');
        if (!pg) return use('Any', 'JSON');
        from.postgresql.add('JSONB');
        return ['Any', 'JSONB'];
    }
  };

  const models = design.tables.map((t) => {
    const singleKey = keysOf(t).length === 1;
    const lines = t.columns.map((c) => {
      const field = fields.get(c.id)!;
      const [hint, type] = typeOf(c);
      const link = links.find((l) => l.from === c);
      const args = [...(field === c.name ? [] : [py(c.name)]), type];
      if (link) {
        from.sqlalchemy.add('ForeignKey');
        args.push(`ForeignKey(${py(`${link.parent.name}.${link.to.name}`)}, ondelete=${py(SQLALCHEMY_ON_DELETE[link.onDelete])})`);
      }
      if (c.isPrimaryKey) args.push('primary_key=True');
      if (c.isPrimaryKey && c.dataType !== 'SERIAL' && ['INTEGER', 'BIGINT'].includes(c.dataType)) args.push('autoincrement=False');
      if (c.isUnique && !(c.isPrimaryKey && singleKey)) args.push('unique=True');
      const parsed = parseDefault(c.defaultValue);
      if (c.dataType === 'UUID' && ((!parsed && c.isPrimaryKey && !link) || (parsed && 'sql' in parsed && isUuidMaker(parsed.sql)))) {
        from.standard.add('import uuid');
        args.push(pg ? 'default=uuid.uuid4' : 'default=lambda: str(uuid.uuid4())');
      } else {
        const sql = defaultSql(c, dialect);
        if (sql) {
          from.sqlalchemy.add('text');
          args.push(`server_default=text(${py(sql.replace(/:/g, '\\:'))})`);
        }
      }
      const nullable = c.isNullable && !c.isPrimaryKey;
      return `    ${field}: Mapped[${nullable ? `${hint} | None` : hint}] = mapped_column(${args.join(', ')})`;
    });
    const related = links.flatMap((l) => {
      const column = py(`${classes.get(l.child.id)}.${fields.get(l.from.id)}`);
      const both: string[] = [];
      if (l.child === t) {
        const optional = l.from.isNullable && !l.from.isPrimaryKey;
        // Which side is the one is not plain when a table points at itself
        const remote = l.child === l.parent ? `, remote_side=${py(`${classes.get(l.parent.id)}.${fields.get(l.to.id)}`)}` : '';
        both.push(`    ${l.up}: Mapped[${optional ? `Optional["${classes.get(l.parent.id)}"]` : `"${classes.get(l.parent.id)}"`}] = relationship(foreign_keys=${column}, back_populates=${py(l.down)}${remote})`);
        if (optional) from.standard.add('from typing import Optional');
      }
      if (l.parent === t) {
        const child = `"${classes.get(l.child.id)}"`;
        if (l.single) from.standard.add('from typing import Optional');
        both.push(`    ${l.down}: Mapped[${l.single ? `Optional[${child}]` : `list[${child}]`}] = relationship(foreign_keys=${column}, back_populates=${py(l.up)})`);
      }
      return both;
    });
    if (related.length > 0) from.orm.add('relationship');
    return [`class ${classes.get(t.id)}(Base):`, `    __tablename__ = ${py(t.name)}`, '', ...lines, ...(related.length > 0 ? ['', ...related] : [])].join('\n');
  });

  const standard = [...from.standard].sort((a, b) => Number(a.startsWith('from')) - Number(b.startsWith('from')) || a.localeCompare(b));
  return [
    ...joinTyping(standard),
    ...(standard.length > 0 ? [''] : []),
    ...(from.sqlalchemy.size > 0 ? [`from sqlalchemy import ${[...from.sqlalchemy].sort().join(', ')}`] : []),
    ...(from.postgresql.size > 0 ? [`from sqlalchemy.dialects.postgresql import ${[...from.postgresql].join(', ')}`] : []),
    `from sqlalchemy.orm import ${[...from.orm].sort().join(', ')}`,
    '',
    '',
    'class Base(DeclarativeBase):',
    '    pass',
    '',
    '',
    models.join('\n\n\n'),
    '',
  ].join('\n');
}

function joinTyping(lines: string[]): string[] {
  const typing = lines.filter((l) => l.startsWith('from typing')).map((l) => l.replace('from typing import ', ''));
  return [...lines.filter((l) => !l.startsWith('from typing')), ...(typing.length > 0 ? [`from typing import ${typing.join(', ')}`] : [])];
}

// ── Django ───────────────────────────────────────────────────────────────────

const DJANGO_ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'CASCADE', SET_NULL: 'SET_NULL', RESTRICT: 'RESTRICT', NO_ACTION: 'DO_NOTHING' };
/** What every model has already. */
const DJANGO_RESERVED = [...KEYWORDS, 'pk', 'objects', 'check', 'clean', 'clean_fields', 'delete', 'full_clean', 'save', 'save_base', 'refresh_from_db', 'serializable_value', 'validate_constraints', 'validate_unique', 'models', 'timezone', 'uuid'];

/** Django has rules of its own for names: no two underscores together, and none at the end. */
function djangoName(name: string): string {
  const plain = name.replace(/_+/g, '_').replace(/^_|_$/g, '');
  return /^[a-z]/i.test(plain) && !DJANGO_RESERVED.includes(plain) ? plain : `${plain}_field`.replace(/^(?![a-z])/i, 'f');
}

/** Django models for a design. Keys over several columns need Django 5.2. */
export function djangoModels(design: Design, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  const classes = uniqueNames(design.tables, (t) => pascal(t.name), [...KEYWORDS, 'Model']);
  const links = linksOf(design);
  const names = new Map<string, string>();
  const taken = new Map(design.tables.map((t) => [t.id, new Set<string>()]));
  for (const t of design.tables) {
    const used = taken.get(t.id)!;
    for (const c of t.columns.filter((x) => !links.some((l) => l.from === x))) names.set(c.id, claim(used, djangoName(c.name), (n) => `${djangoName(c.name)}_${n}`));
    // A link called user also takes user_id
    for (const l of links.filter((x) => x.child === t)) {
      const base = djangoName(linkName(l));
      let name = base;
      for (let n = 2; used.has(name) || used.has(`${name}_id`); n++) name = `${base}_${n}`;
      used.add(name).add(`${name}_id`);
      names.set(l.from.id, name);
    }
  }
  const imports = new Set<string>();

  const defaultOf = (c: ColumnDef): { args: string[]; note?: string } => {
    const parsed = parseDefault(c.defaultValue);
    if (!parsed) {
      if (c.dataType === 'UUID' && c.isPrimaryKey) return makeUuid();
      return c.dataType === 'TIMESTAMP' ? now() : { args: [] };
    }
    if ('sql' in parsed) {
      if (isNow(parsed.sql) && c.dataType === 'TIMESTAMP') return now();
      if (isUuidMaker(parsed.sql) && c.dataType === 'UUID') return makeUuid();
      return { args: [], note: `default in the database: ${parsed.sql.replace(/\s+/g, ' ')}` };
    }
    const { value } = parsed;
    if (typeof value === 'boolean') return { args: [`default=${value ? 'True' : 'False'}`] };
    return { args: [`default=${typeof value === 'number' && c.dataType !== 'DECIMAL' ? value : py(String(value))}`] };
  };
  const now = () => {
    imports.add('from django.utils import timezone');
    return { args: ['default=timezone.now'] };
  };
  const makeUuid = () => {
    imports.add('import uuid');
    return { args: ['default=uuid.uuid4'] };
  };
  const field = (c: ColumnDef): [string, string[]] => {
    switch (c.dataType) {
      case 'VARCHAR': return ['CharField', ['max_length=255']];
      case 'TEXT': return pg || !(c.isPrimaryKey || c.isUnique || c.isForeignKey) ? ['TextField', []] : ['CharField', ['max_length=255']];
      case 'INTEGER': return ['IntegerField', []];
      case 'SERIAL': return [c.isPrimaryKey ? 'AutoField' : 'IntegerField', []];
      case 'BIGINT': return ['BigIntegerField', []];
      case 'DECIMAL': return ['DecimalField', ['max_digits=10', 'decimal_places=2']];
      case 'BOOLEAN': return ['BooleanField', []];
      case 'TIMESTAMP': return ['DateTimeField', []];
      case 'DATE': return ['DateField', []];
      case 'UUID': return pg ? ['UUIDField', []] : ['CharField', ['max_length=36']];
      case 'JSON': return ['JSONField', []];
    }
  };

  const models = design.tables.map((t) => {
    const key = keysOf(t);
    const lines = t.columns.map((c) => {
      const name = names.get(c.id)!;
      const link = links.find((l) => l.from === c);
      const isKey = c.isPrimaryKey && key.length === 1;
      const nullable = c.isNullable && !c.isPrimaryKey;
      const single = isSingle(t, c);
      let kind: string;
      const args: string[] = [];
      let note: string | undefined;
      if (link) {
        const target = classes.get(link.parent.id)!;
        // Django refuses to empty a column that always needs a value
        const action = link.onDelete === 'SET_NULL' && !nullable ? 'RESTRICT' : DJANGO_ON_DELETE[link.onDelete];
        kind = single ? 'OneToOneField' : 'ForeignKey';
        args.push(link.parent === t ? '"self"' : py(target), `on_delete=models.${action}`);
        if (!(link.to.isPrimaryKey && keysOf(link.parent).length === 1)) args.push(`to_field=${py(names.get(link.to.id)!)}`);
        const back = claim(taken.get(link.parent.id)!, djangoName(t.name), (n) => `${djangoName(t.name)}_${n}`);
        args.push(`related_name=${py(back)}`);
        if (`${name}_id` !== c.name) args.push(`db_column=${py(c.name)}`);
      } else {
        const [type, options] = field(c);
        kind = type;
        args.push(...options);
        if (name !== c.name) args.push(`db_column=${py(c.name)}`);
        const made = defaultOf(c);
        args.push(...(c.dataType === 'SERIAL' ? [] : made.args));
        note = made.note;
        if (c.isUnique && !isKey) args.push('unique=True');
      }
      if (isKey) args.push('primary_key=True');
      if (nullable) args.push('null=True', 'blank=True');
      return `    ${name} = models.${kind}(${args.join(', ')})${note ? `  # ${note}` : ''}`;
    });
    if (key.length > 1) {
      const attributes = key.map((c) => py(links.some((l) => l.from === c) ? `${names.get(c.id)}_id` : names.get(c.id)!));
      lines.unshift(`    pk = models.CompositePrimaryKey(${attributes.join(', ')})`);
    }
    return [`class ${classes.get(t.id)}(models.Model):`, ...lines, '', '    class Meta:', `        db_table = ${py(t.name)}`].join('\n');
  });

  const standard = [...imports].filter((i) => i.startsWith('import'));
  return [
    ...(standard.length > 0 ? [...standard, ''] : []),
    'from django.db import models',
    ...[...imports].filter((i) => i.startsWith('from')),
    '',
    '',
    models.join('\n\n\n'),
    '',
  ].join('\n');
}
