import type { DbDialect, OnDeleteAction, RecipeFile } from '@relatrix/contracts';
import { topologicalSort } from '../generate/engine';
import type { ColumnDef, Design, TableDef } from '../types';
import { isSingle, keysOf, linkName, linksOf } from './links';
import { defaultSql } from '../sql';
import { isNow } from '../sql/options';
import { camel, claim, parseDefault, pascal, uniqueNames } from './names';

const ON_DELETE: Record<OnDeleteAction, string> = { CASCADE: 'cascade', SET_NULL: 'set null', RESTRICT: 'restrict', NO_ACTION: 'no action' };

/** Words PHP keeps for itself, and classes the files use. */
const PHP_RESERVED = ['Abstract', 'And', 'Array', 'As', 'Bool', 'Break', 'Callable', 'Case', 'Catch', 'Class', 'Clone', 'Const', 'Continue', 'Declare', 'Default', 'Do', 'Echo', 'Else', 'Empty', 'Enum', 'Exit', 'Extends', 'False', 'Final', 'Float', 'Fn', 'For', 'Foreach', 'Function', 'Global', 'Goto', 'If', 'Implements', 'Include', 'Int', 'Interface', 'Isset', 'Iterable', 'List', 'Match', 'Mixed', 'Namespace', 'Never', 'New', 'Null', 'Object', 'Or', 'Parent', 'Print', 'Private', 'Protected', 'Public', 'Readonly', 'Require', 'Return', 'Self', 'Static', 'String', 'Switch', 'Throw', 'Trait', 'True', 'Try', 'Unset', 'Use', 'Var', 'Void', 'While', 'Xor', 'Yield', 'Model', 'BelongsTo', 'HasMany', 'HasOne', 'HasUuids'];
/** Methods of every Eloquent model that a link must not replace. */
const MODEL_METHODS = ['all', 'append', 'attributes', 'boot', 'booted', 'cast', 'casts', 'connection', 'delete', 'destroy', 'escape', 'fill', 'fresh', 'is', 'load', 'only', 'push', 'query', 'refresh', 'relations', 'replicate', 'resolve', 'save', 'syncOriginal', 'toArray', 'toJson', 'touch', 'update', 'usesTimestamps', 'with', 'without', 'on', 'newQuery', 'getKey', 'getTable', 'increment', 'decrement', 'offset'];

const php = (text: string): string => `'${text.replace(/[\\']/g, '\\$&')}'`;

const TIMESTAMPS = ['created_at', 'updated_at'];
const hasTimestamps = (t: TableDef): boolean => TIMESTAMPS.every((name) => t.columns.some((c) => c.name === name && c.dataType === 'TIMESTAMP'));

function castOf(c: ColumnDef): string | undefined {
  switch (c.dataType) {
    case 'DECIMAL': return 'decimal:2';
    case 'BOOLEAN': return 'boolean';
    case 'TIMESTAMP': return 'datetime';
    case 'DATE': return 'date';
    case 'JSON': return 'array';
    default: return undefined;
  }
}

/** An Eloquent model for each table, and one migration that creates them all. */
export function laravelFiles(design: Design, dialect: DbDialect): RecipeFile[] {
  const classes = uniqueNames(design.tables, (t) => (PHP_RESERVED.includes(pascal(t.name)) ? `${pascal(t.name)}Model` : pascal(t.name)));
  const taken = new Map(design.tables.map((t) => [t.id, new Set([...MODEL_METHODS, ...t.columns.map((c) => c.name)])]));
  const links = linksOf(design).map((l) => ({ ...l, up: claim(taken.get(l.child.id)!, camel(linkName(l))), down: claim(taken.get(l.parent.id)!, camel(l.child.name)), single: isSingle(l.child, l.from) }));

  const models = design.tables.map((t): RecipeFile => {
    const key = keysOf(t);
    const [only] = key;
    const uses = new Set(['Illuminate\\Database\\Eloquent\\Model']);
    const properties = [`    protected $table = ${php(t.name)};`];
    const makesUuid = key.length === 1 && only.dataType === 'UUID' && !links.some((l) => l.from === only);
    if (key.length === 1) {
      if (only.name !== 'id') properties.push(`    protected $primaryKey = ${php(only.name)};`);
      if (makesUuid) uses.add('Illuminate\\Database\\Eloquent\\Concerns\\HasUuids');
      else if (only.dataType !== 'SERIAL') properties.push('    public $incrementing = false;', ...(['INTEGER', 'BIGINT'].includes(only.dataType) ? [] : ["    protected $keyType = 'string';"]));
    } else {
      properties.push(`    // ${key.length === 0 ? 'This table has no key' : `The key is ${key.map((c) => c.name).join(' and ')}`}, which Eloquent can't use to find or save one row`, '    protected $primaryKey = null;', '    public $incrementing = false;');
    }
    if (!hasTimestamps(t)) properties.push('    public $timestamps = false;');
    const fillable = t.columns.filter((c) => c.dataType !== 'SERIAL' && !(makesUuid && c === only) && !(hasTimestamps(t) && TIMESTAMPS.includes(c.name)));
    properties.push(`    protected $fillable = [\n${fillable.map((c) => `        ${php(c.name)},`).join('\n')}\n    ];`);

    const methods: string[] = [];
    const casts = t.columns.flatMap((c) => (castOf(c) ? [`            ${php(c.name)} => ${php(castOf(c)!)},`] : []));
    if (casts.length > 0) methods.push(`    protected function casts(): array\n    {\n        return [\n${casts.join('\n')}\n        ];\n    }`);
    const link = (name: string, kind: 'BelongsTo' | 'HasMany' | 'HasOne', args: string): void => {
      uses.add(`Illuminate\\Database\\Eloquent\\Relations\\${kind}`);
      methods.push(`    public function ${name}(): ${kind}\n    {\n        return $this->${kind[0].toLowerCase()}${kind.slice(1)}(${args});\n    }`);
    };
    for (const l of links.filter((x) => x.child === t)) link(l.up, 'BelongsTo', `${classes.get(l.parent.id)}::class, ${php(l.from.name)}, ${php(l.to.name)}`);
    for (const l of links.filter((x) => x.parent === t)) link(l.down, l.single ? 'HasOne' : 'HasMany', `${classes.get(l.child.id)}::class, ${php(l.from.name)}, ${php(l.to.name)}`);

    const name = classes.get(t.id)!;
    return {
      name: `app/Models/${name}.php`,
      content: [
        '<?php', '', 'namespace App\\Models;', '',
        ...[...uses].sort().map((u) => `use ${u};`), '',
        `class ${name} extends Model`, '{',
        ...(makesUuid ? ['    use HasUuids;', ''] : []),
        properties.join('\n'),
        ...methods.flatMap((m) => ['', m]),
        '}', '',
      ].join('\n'),
    };
  });
  return [...models, { name: 'database/migrations/2025_01_01_000000_create_relatrix_tables.php', content: migration(design, dialect) }];
}

function migration(design: Design, dialect: DbDialect): string {
  const pg = dialect === 'postgresql';
  const links = linksOf(design);
  const tables = topologicalSort(design.tables, design.relationships);
  const usesRaw = { yes: false };

  const column = (t: TableDef, c: ColumnDef): string => {
    const single = keysOf(t).length === 1;
    const link = links.find((l) => l.from === c);
    // Laravel's own counters are unsigned, and MySQL wants both ends alike
    const method = c.dataType === 'SERIAL' ? (c.isPrimaryKey && single ? 'increments' : 'unsignedInteger')
      : c.dataType === 'INTEGER' && link?.to.dataType === 'SERIAL' ? 'unsignedInteger'
        : c.dataType === 'TEXT' && !pg && (c.isPrimaryKey || c.isUnique || c.isForeignKey) ? 'string'
          : { VARCHAR: 'string', TEXT: 'text', INTEGER: 'integer', BIGINT: 'bigInteger', DECIMAL: 'decimal', BOOLEAN: 'boolean', TIMESTAMP: pg ? 'timestampTz' : 'dateTime', DATE: 'date', UUID: 'uuid', JSON: pg ? 'jsonb' : 'json' }[c.dataType];
    let code = `$table->${method}(${php(c.name)}${c.dataType === 'DECIMAL' ? ', 10, 2' : ''})`;
    if (c.isNullable && !c.isPrimaryKey) code += '->nullable()';
    const parsed = c.dataType === 'SERIAL' ? null : parseDefault(c.defaultValue);
    if ((!parsed && c.dataType === 'TIMESTAMP') || (parsed && 'sql' in parsed && isNow(parsed.sql))) code += '->useCurrent()';
    else if (parsed && ('sql' in parsed || defaultSql(c, dialect)!.startsWith('('))) {
      usesRaw.yes = true;
      code += `->default(DB::raw(${php(defaultSql(c, dialect)!)}))`;
    } else if (parsed) code += `->default(${typeof parsed.value === 'string' ? php(parsed.value) : parsed.value})`;
    if (c.isPrimaryKey && single && c.dataType !== 'SERIAL') code += '->primary()';
    else if (c.isUnique && !(c.isPrimaryKey && single)) code += '->unique()';
    return `            ${code};`;
  };

  const creates = tables.map((t) => {
    const key = keysOf(t);
    const lines = t.columns.map((c) => column(t, c));
    if (key.length > 1) lines.push(`            $table->primary([${key.map((c) => php(c.name)).join(', ')}]);`);
    return `        Schema::create(${php(t.name)}, function (Blueprint $table) {\n${lines.join('\n')}\n        });`;
  });
  // After all tables, so that two can point at each other
  const foreign = tables.flatMap((t) => {
    const own = links.filter((l) => l.child === t);
    if (own.length === 0) return [];
    const lines = own.map((l) => `            $table->foreign(${php(l.from.name)})->references(${php(l.to.name)})->on(${php(l.parent.name)})->onDelete(${php(ON_DELETE[l.onDelete])});`);
    return [`        Schema::table(${php(t.name)}, function (Blueprint $table) {\n${lines.join('\n')}\n        });`];
  });
  const linked = tables.filter((t) => links.some((l) => l.child === t));
  const down = [
    ...linked.map((t) => `        Schema::table(${php(t.name)}, function (Blueprint $table) {\n${links.filter((l) => l.child === t).map((l) => `            $table->dropForeign([${php(l.from.name)}]);`).join('\n')}\n        });`),
    ...[...tables].reverse().map((t) => `        Schema::dropIfExists(${php(t.name)});`),
  ];
  return [
    '<?php', '',
    'use Illuminate\\Database\\Migrations\\Migration;',
    'use Illuminate\\Database\\Schema\\Blueprint;',
    ...(usesRaw.yes ? ['use Illuminate\\Support\\Facades\\DB;'] : []),
    'use Illuminate\\Support\\Facades\\Schema;', '',
    'return new class extends Migration', '{',
    '    public function up(): void', '    {', [...creates, ...foreign].join('\n\n'), '    }', '',
    '    public function down(): void', '    {', down.join('\n'), '    }',
    '};', '',
  ].join('\n');
}
