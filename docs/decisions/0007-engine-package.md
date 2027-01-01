# 0007. The generator and the SQL builders are a package

- Status: Accepted
- Date: 2026-12-26

## Context
A recipe (U10) has to fill a developer's or a CI database with the same rows
every time. If the API made those rows, every CI run would need the API, an
access key and a network, and databases on private networks could not be filled
at all: the SSRF guard refuses them, on purpose.

## Decision
`packages/engine` holds everything that turns a design into something else:
rows, `CREATE TABLE` statements, facts and their answer keys, difficult rows,
timelines, Prisma and Drizzle files. It opens no connections and reads no
environment. The API uses it, and so does `packages/cli`, the `relatrix`
command, which connects to the database it is pointed at.

A recipe holds the whole design and the day it was made for, so the command
needs nothing but the file.

## Consequences
- No access keys were needed for U10. U11 still needs them.
- The same rows depend on the version of the engine and of Faker, not only on
  the recipe. Changing how values are made changes what old recipes give:
  say so in the release.
- The API's own tests no longer cover the generator. They are in the package.
- On npm the engine is inside the `relatrix` package: see [0014](0014-npm-package.md).
