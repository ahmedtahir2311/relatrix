import type { CodeFormat, DbDialect, RecipeFile } from '@relatrix/contracts';
import type { Generated } from '../generate/run';
import type { Design } from '../types';
import { dbmlSchema, mermaidDiagram } from './diagrams';
import { drizzleFiles } from './drizzle';
import { laravelFiles } from './laravel';
import { prismaFiles } from './prisma';
import { djangoModels, sqlalchemyModels } from './python';
import { typeormEntities } from './typeorm';

/** A design as code. The rows, if given, become a seed file for the formats that have one. */
export function codeFiles(format: CodeFormat, design: Design, dialect: DbDialect, rows?: Generated): RecipeFile[] {
  switch (format) {
    case 'prisma': return prismaFiles(design, dialect, rows);
    case 'drizzle': return drizzleFiles(design, dialect, rows);
    case 'typeorm': return [{ name: 'entities.ts', content: typeormEntities(design, dialect) }];
    case 'sqlalchemy': return [{ name: 'models.py', content: sqlalchemyModels(design, dialect) }];
    case 'django': return [{ name: 'models.py', content: djangoModels(design, dialect) }];
    case 'laravel': return laravelFiles(design, dialect);
    case 'dbml': return [{ name: 'schema.dbml', content: dbmlSchema(design, dialect) }];
    case 'mermaid': return [{ name: 'schema.mmd', content: mermaidDiagram(design) }];
  }
}
