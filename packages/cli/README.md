# @relatrix/cli

Fills a PostgreSQL or MySQL database from a Relatrix recipe. It needs no account
and no API. The same recipe gives the same rows on every computer.

> Not published to npm yet. Inside this repository, run `pnpm relatrix` after `pnpm build`.

## The command

```bash
relatrix seed shop.recipe.json --url postgresql://postgres:password@localhost:5432/shop_dev
```

| Command | What it does |
| --- | --- |
| `seed` | Creates the tables that are missing, and fills them. `--replace` drops the recipe's tables first, with everything in them |
| `check` | Runs the recipe's answer key against a database that was filled from it |
| `sql` | Writes the tables and rows as one SQL file |
| `code` | Writes the tables as models or a diagram: `--format prisma`, `drizzle`, `typeorm`, `sqlalchemy`, `django`, `laravel`, `dbml` or `mermaid` |

`relatrix --help` lists the options. Without `--url` it uses `DATABASE_URL`.
Dropping tables on another computer needs `--yes`.

## In a test

```ts
import { seed } from '@relatrix/cli';

const { customers } = await seed('shop.recipe.json', { url: testDb, replace: true });
```

More: [seeding in tests and CI](../../docs/guides/seeding-in-ci.md).
