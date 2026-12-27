# Seeding a database in tests and CI

A recipe file gives the same rows on every computer. Make one with "Save as a
recipe" in the Generate panel, and keep it with your code.

> The action and the package are not published yet. Until then they work only
> inside this repository. See [Publishing](#publishing).

## In a GitHub workflow

```yaml
- uses: relatrix/seed-action@v1
  with:
    recipe: shop.recipe.json
    url: ${{ env.DATABASE_URL }}
```

| Input | Default | What it does |
| --- | --- | --- |
| `recipe` | required | The path of the recipe file |
| `url` | `DATABASE_URL` | `postgresql://` or `mysql://` address. Hidden in the log |
| `replace` | `false` | Drops the recipe's tables first, with everything in them |
| `allow-remote` | `false` | Allows `replace` for a database that is not on `localhost` |
| `check` | `false` | Runs the recipe's answer key, and fails if an answer is wrong |

In a job that runs in a container, the database's host is the service's name and
not `localhost`, so `replace` needs `allow-remote` there.

## In a test

```ts
import { seed } from '@relatrix/cli';

beforeAll(async () => {
  const { customers } = await seed('shop.recipe.json', { url: testDb, replace: true });
});
```

It works in Vitest, Jest and anything else that runs Node. It gives back the rows
of each table, by its name. Without `replace`, tables that are filled already make
it fail and nothing is added. `allowRemote: true` allows `replace` for a database
on another computer.

## Publishing

The action: put `packages/action/action.yml` and the built
`packages/action/dist/index.js` in a public repository named `relatrix/seed-action`,
and tag it `v1`. `pnpm --filter @relatrix/action... build` makes the file, which
needs nothing beside it.

The package: remove `"private": true` from `packages/contracts`, `engine` and
`cli`, then run `pnpm publish` in each, in that order.
