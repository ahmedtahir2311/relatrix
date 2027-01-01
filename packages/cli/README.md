# @relatrix/cli

The `relatrix` command, and `seed()` for tests. They fill a PostgreSQL or MySQL
database from a recipe, without an account or the API.

- How to use it: [using the package in your code](../../docs/guides/using-the-package.md).
- Inside this repository: `pnpm build` once, then `pnpm relatrix --help`.

## The npm package

On npm this is [`relatrix`](https://www.npmjs.com/package/relatrix). `pnpm package` makes it in
`packages/cli/build`, from `src`, `npm/README.md` and `scripts/package.mjs`. Don't
edit that folder: it is made again each time.

What `src/index.ts` exports is the package's public API. `test/package.int.spec.ts`
installs it in an empty project and uses it there. To publish it, see
[Publishing](../../docs/guides/seeding-in-ci.md#publishing).
