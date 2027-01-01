# Using the relatrix package in your code

The `relatrix` package fills a PostgreSQL or MySQL database from a recipe file.
It gives the same rows on every computer, and needs no account and no Relatrix
server. Use it to fill your own database, in tests, and in CI.

These examples use the ready-made shop design. The same guide is on the website,
at `/npm-package`.

## 1. Save a recipe

In Relatrix, open a design and choose **Generate**, then **Save as a recipe**.
Download `relatrix.json` and put it in your project, next to `package.json`. It
holds the tables, the row counts and the rules for the data.

## 2. Install the package

It needs Node 22 or newer. Once it is on npm:

```bash
npm install --save-dev relatrix
```

It is not on npm yet. Until then, make it from the repository, which needs Node
24 and pnpm, and install the file:

```bash
# In a copy of the Relatrix repository
pnpm install
pnpm package

# In your project
npm install --save-dev ../relatrix/packages/cli/build/relatrix-1.0.0.tgz
```

## 3. Fill a database

```bash
npx relatrix seed relatrix.json --url postgresql://postgres:password@localhost:5432/shop
```

The database has to exist. The command creates the tables, adds the rows and
prints how many each table got. Without `--url` it uses `DATABASE_URL`.

```bash
# Create the tables that are missing, and fill them
npx relatrix seed relatrix.json --url postgresql://postgres:password@localhost:5432/shop

# Start over: drop the recipe's tables, then fill them again
npx relatrix seed relatrix.json --replace --url postgresql://postgres:password@localhost:5432/shop

# Check that the database gives the answers the recipe expects
npx relatrix check relatrix.json --url postgresql://postgres:password@localhost:5432/shop

# Or write a file, without a database
npx relatrix sql relatrix.json --dialect mysql --out shop.sql
npx relatrix code relatrix.json --format prisma --out generated
```

`code` writes files over ones with the same name, so give it a folder of its own.

To give the whole team a short command, put it in `package.json`:

```json
{
  "scripts": {
    "db:seed": "relatrix seed relatrix.json",
    "db:reset": "relatrix seed relatrix.json --replace"
  }
}
```

## 4. Use it in a test

`seed()` does the same from code, and gives back the rows of each table by its
name. A test then knows what is in the database:

```ts
import { beforeAll, expect, it } from 'vitest';
import { seed, type SeededRows } from 'relatrix';
import { findByEmail } from './customers';

const url = 'postgresql://postgres:password@localhost:5432/shop_test';
let rows: SeededRows;

beforeAll(async () => {
  rows = await seed('relatrix.json', { url, replace: true });
});

it('finds a customer by email', async () => {
  const [first] = rows.customers;
  expect(await findByEmail(String(first.email))).toMatchObject({ id: first.id });
});
```

`findByEmail` is your own code. In Jest, leave out the first line.

| Option | In the command | What it does |
| --- | --- | --- |
| `url` | `--url` | `postgresql://` or `mysql://` address |
| `replace` | `--replace` | Drops the recipe's tables first, with everything in them |
| `allowRemote` | `--yes` | Allows `replace` for a database on another computer |

The rows hold dates as text (`'2025-03-01T12:03:57.224Z'`) and amounts as
numbers. Your database driver may give them back in another form.

### Once, before all tests

Test files often run at the same time. If several of them replace the same
tables, they get in each other's way. Fill the database once instead:

```js
// Name this file as globalSetup in the config of Vitest, Jest or Playwright
import { seed } from 'relatrix';

export default async function setup() {
  await seed('relatrix.json', { url: process.env.TEST_DATABASE_URL, replace: true });
}
```

## 5. Use it in CI

```yaml
name: Test
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17
        env:
          POSTGRES_PASSWORD: password
        ports: ["5432:5432"]
        options: --health-cmd pg_isready --health-interval 5s
    env:
      DATABASE_URL: postgresql://postgres:password@localhost:5432/postgres
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npm ci
      - run: npx relatrix seed relatrix.json
      - run: npx relatrix check relatrix.json
      - run: npm test
```

`check` runs the questions the recipe has answers to, and fails when the database
gives another answer. There is also a [GitHub Action](seeding-in-ci.md).

## When something goes wrong

| What you see | What to do |
| --- | --- |
| `No rows were added` | The tables hold rows already, and nothing was changed. Add `replace` to start over |
| `replace deletes tables on ...` | The database is on another computer. Look at the address again. If it is right, add `allowRemote: true` or `--yes` |
| `... is not a recipe` | The file was changed by hand, or is something else. Save it again from Relatrix |
| The rows are different from a teammate's | Compare `relatrix.json` and the version of the package. Keep the recipe and your lock file in Git |
