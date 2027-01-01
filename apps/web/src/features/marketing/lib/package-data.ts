// The examples of the relatrix package. docs/guides/using-the-package.md has the
// same ones, which package-data.test.ts checks.

export interface CodeExample {
  name: string;
  file: string;
  text: string;
}

export const INSTALL = "npm install --save-dev relatrix";
/** Until it is on npm: made from the repository, and installed from the file. */
export const INSTALL_FROM_SOURCE = `# In a copy of the Relatrix repository
pnpm install
pnpm package

# In your project
npm install --save-dev ../relatrix/packages/cli/build/relatrix-1.0.0.tgz`;

export const SEED_COMMAND = "npx relatrix seed relatrix.json --url postgresql://postgres:password@localhost:5432/shop";

export const IN_ONE_TEST: CodeExample = {
  name: "One test",
  file: "customers.test.ts",
  text: `import { beforeAll, expect, it } from 'vitest';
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
});`,
};

export const IN_CI: CodeExample = {
  name: "GitHub Actions",
  file: ".github/workflows/test.yml",
  text: `name: Test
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
      - run: npm test`,
};

export const ON_THE_COMMAND_LINE: CodeExample = {
  name: "Command line",
  file: "In a terminal",
  text: `# Create the tables that are missing, and fill them
npx relatrix seed relatrix.json --url postgresql://postgres:password@localhost:5432/shop

# Start over: drop the recipe's tables, then fill them again
npx relatrix seed relatrix.json --replace --url postgresql://postgres:password@localhost:5432/shop

# Check that the database gives the answers the recipe expects
npx relatrix check relatrix.json --url postgresql://postgres:password@localhost:5432/shop

# Or write a file, without a database
npx relatrix sql relatrix.json --dialect mysql --out shop.sql
npx relatrix code relatrix.json --format prisma --out generated`,
};

export const EXAMPLES_IN_CODE: CodeExample[] = [
  IN_ONE_TEST,
  {
    name: "Before all tests",
    file: "global-setup.mjs",
    text: `// Name this file as globalSetup in the config of Vitest, Jest or Playwright
import { seed } from 'relatrix';

export default async function setup() {
  await seed('relatrix.json', { url: process.env.TEST_DATABASE_URL, replace: true });
}`,
  },
  {
    name: "A script",
    file: "package.json",
    text: `{
  "scripts": {
    "db:seed": "relatrix seed relatrix.json",
    "db:reset": "relatrix seed relatrix.json --replace"
  }
}`,
  },
  IN_CI,
  ON_THE_COMMAND_LINE,
];
