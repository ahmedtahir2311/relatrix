# 0014. One npm package, with the generator inside it

- Status: Accepted
- Date: 2027-01-01

## Context
The command and `seed()` should work in any project, without this repository. They
use two of our packages, Faker and Zod. A recipe promises the same rows on every
computer, and another version of Faker gives other rows.

## Decision
We publish one package, `relatrix`. `pnpm package` puts it together in
`packages/cli/build` from `packages/cli`, and bundles our packages, Faker and Zod
into one CommonJS file. Only the database drivers, `pg` and `mysql2`, are
dependencies. The workspace package stays private as `@relatrix/cli`, since the
root of the repository already has the name `relatrix`.

## Alternatives
- **Publish contracts, engine and cli.** Three packages to release together, two of
  which nobody else should use, and Faker could change under them.
- **ES modules.** Jest loads CommonJS without settings, and `import` can load it too.

## Consequences
- The recipe and one version number decide the rows.
- The download is 1.2 MB, mostly names and words in every language.
- A fix in Faker or Zod reaches people only when we release again.
- The types in `packages/cli/src/index.ts` can't use those of our other packages.
  The script stops when they do.
- The licences of what is inside go along in `THIRD-PARTY-LICENSES.txt`.
