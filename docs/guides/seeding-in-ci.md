# Seeding a database in tests and CI

A recipe file gives the same rows on every computer. Make one with "Save as a
recipe" in the Generate panel, and keep it with your code.

> The action is not published yet, and works only inside this repository. The
> package is not on npm yet, but you can make it and install the file. See
> [Publishing](#publishing).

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

## In a test, or without the action

Use the `relatrix` package: [using the package in your code](using-the-package.md).

## Publishing

The action: put `packages/action/action.yml` and the built
`packages/action/dist/index.js` in a public repository named `relatrix/seed-action`,
and tag it `v1`. `pnpm --filter @relatrix/action... build` makes the file, which
needs nothing beside it.

The package:

1. Set the version in `packages/cli/package.json`. npm takes each version once.
2. Run `pnpm package`. It makes `packages/cli/build`, which is all that goes to npm.
3. Run `npm login`, then `npm publish` in `packages/cli/build`.
4. After the first time, set `ON_NPM` in `apps/web/src/lib/site.ts` to `true`, and
   take "not on npm yet" out of [the guide](using-the-package.md) and the READMEs.

The integration tests install that folder in an empty project and use it there.
A new version of Faker, or a change to the generator, can change the rows a recipe
gives. That needs a new major version. Why it is built this way:
[decision 0014](../decisions/0014-npm-package.md).
