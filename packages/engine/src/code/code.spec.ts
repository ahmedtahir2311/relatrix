import { CODE_FORMATS } from '@relatrix/contracts';
import { buildSQL } from '../sql';
import { codeFiles } from './index';
import { hardDesign } from './test-design';

const text = (format: (typeof CODE_FORMATS)[number], dialect: 'postgresql' | 'mysql' = 'postgresql') =>
  codeFiles(format, hardDesign, dialect).map((f) => f.content).join('\n');

// Each snapshot was run through its real tool on PostgreSQL and MySQL, and the
// tables it made compared with Relatrix's own SQL. Do the same before accepting
// a changed one.
describe.each(['postgresql', 'mysql'] as const)('a difficult design on %s', (dialect) => {
  it.each(CODE_FORMATS)('as %s', (format) => {
    const files = codeFiles(format, hardDesign, dialect);
    expect(files.map((f) => `=== ${f.name} ===\n${f.content}`).join('\n')).toMatchSnapshot();
  });
});

describe('what each format must keep', () => {
  it('names every table in every format', () => {
    for (const format of CODE_FORMATS) for (const t of hardDesign.tables) expect(text(format), `${format}: ${t.name}`).toContain(t.name);
  });

  it('writes CURRENT_TIMESTAMP as SQL, not as a word', () => {
    for (const format of CODE_FORMATS) expect(text(format), format).not.toContain("'CURRENT_TIMESTAMP'");
    for (const dialect of ['postgresql', 'mysql'] as const) {
      const sql = buildSQL(hardDesign.tables, hardDesign.relationships, { dialect, mode: 'safe', schemaName: 'x' });
      expect(sql).toContain('DEFAULT CURRENT_TIMESTAMP');
    }
  });

  it('keeps words a language has for itself out of the way', () => {
    expect(text('sqlalchemy')).toContain('metadata_: Mapped[Any | None] = mapped_column("metadata", JSONB)');
    expect(text('django')).toContain('class_field = models.CharField(max_length=255, db_column="class"');
    expect(text('laravel')).toContain('class ListModel extends Model');
  });

  it('tells two links to one table apart', () => {
    expect(text('typeorm')).toContain('(other) => other.orders2');
    expect(text('django')).toContain('related_name="orders_2"');
    expect(text('laravel')).toContain('function orders2(): HasMany');
  });

  it('draws a one-to-one link differently from one-to-many', () => {
    expect(text('mermaid')).toContain('customers ||--o| profiles : customer_id');
    expect(text('mermaid')).toContain('customers ||--o{ orders : buyer_id');
    expect(text('dbml')).toContain('Ref: "profiles"."customer_id" - "customers"."id"');
  });

  it('writes a design with no tables', () => {
    for (const format of CODE_FORMATS) expect(() => codeFiles(format, { tables: [], relationships: [] }, 'postgresql'), format).not.toThrow();
  });
});
