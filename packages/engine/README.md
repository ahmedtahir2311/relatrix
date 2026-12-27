# @relatrix/engine

Turns a Relatrix design into rows, SQL and code. It opens no connections and
reads no environment, so it runs anywhere Node does. The same recipe gives the
same rows on every computer.

```ts
import { recipeSchema } from '@relatrix/contracts';
import { recipeRows, recipeTables, runRecipe } from '@relatrix/engine';

const recipe = recipeSchema.parse(json);
const create = recipeTables(recipe, 'postgresql', 'safe');
for (const sql of recipeRows(runRecipe(recipe), 'postgresql')) {
  // run the pieces in order, on one connection
}
```

- `src/generate`: rows. Parents before children, dates in order, totals that add up, answer keys
- `src/code`: Prisma, Drizzle, TypeORM, SQLAlchemy, Django, Laravel, DBML and Mermaid

Before accepting a changed snapshot of an export format, run its output through
the real tool on PostgreSQL and MySQL.
