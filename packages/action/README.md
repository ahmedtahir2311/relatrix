# Relatrix seed action

Fills the database of a GitHub workflow from a Relatrix recipe.

> Not published yet: `ahmedtahir2311/relatrix-action` doesn't exist until it is.

```yaml
- uses: ahmedtahir2311/relatrix-action@v1
  with:
    recipe: shop.recipe.json
    url: ${{ env.DATABASE_URL }}
```

The inputs, a test helper and how to publish it are in
[seeding in tests and CI](../../docs/guides/seeding-in-ci.md).

`pnpm --filter @relatrix/action... build` makes `dist/index.js`, one file that
needs nothing beside it. It is built, not committed.
