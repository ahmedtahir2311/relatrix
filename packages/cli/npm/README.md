# relatrix

Fills a PostgreSQL or MySQL database with realistic test data, from one recipe
file. The same file gives the same rows on every computer and in CI. It needs no
account and no server of ours.

```bash
npm install --save-dev relatrix
npx relatrix seed relatrix.json --url postgresql://postgres:password@localhost:5432/shop
```

Needs Node 22 or newer.

## Get a recipe

A recipe holds your tables, how they are linked, and how many rows each gets.
Design the tables in [Relatrix](https://github.com/ahmedtahir2311/relatrix), or
import your SQL, Prisma or Drizzle file there. Then choose "Save as a recipe" in
the Generate panel, and keep `relatrix.json` with your code.

## The command

| Command | What it does |
| --- | --- |
| `relatrix seed <recipe>` | Creates the tables that are missing, and fills them. `--replace` drops the recipe's tables first, with everything in them |
| `relatrix check <recipe>` | Checks that the database gives the answers the recipe expects |
| `relatrix sql <recipe>` | Writes the tables and rows as one SQL file |
| `relatrix code <recipe>` | Writes the tables as models or a diagram: `--format prisma`, `drizzle`, `typeorm`, `sqlalchemy`, `django`, `laravel`, `dbml` or `mermaid` |

`npx relatrix --help` lists the options. Without `--url` it uses `DATABASE_URL`.
Dropping tables on another computer needs `--yes`.

## In a test

```ts
import { seed } from 'relatrix';

beforeAll(async () => {
  const { customers } = await seed('relatrix.json', { url: testDb, replace: true });
});
```

It works in Vitest, Jest and anything else that runs Node, and gives back the
rows of each table, by its name. More examples, for CI and for filling a database
once before all tests, are in
[the guide](https://github.com/ahmedtahir2311/relatrix/blob/main/docs/guides/using-the-package.md).

| Option | What it does |
| --- | --- |
| `url` | `postgresql://` or `mysql://` address |
| `replace` | Drops the recipe's tables first, with everything in them. Without it, tables that are filled already make it fail, and nothing is added |
| `allowRemote` | Allows `replace` for a database on another computer |

## License

Apache 2.0. `THIRD-PARTY-LICENSES.txt` has the licenses of the packages inside it.
Problems and ideas: [GitHub issues](https://github.com/ahmedtahir2311/relatrix/issues).
