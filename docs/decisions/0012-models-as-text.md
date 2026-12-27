# 0012. Models are written and read as text

- Status: Accepted
- Date: 2026-12-27

## Context
People have their tables in Prisma, Drizzle or SQL, and want them back as models
for their own framework. Each tool has a parser or generator of its own, in its
own language, often one that runs the user's code.

## Decision
`packages/engine/src/code` writes each format as plain text, from the same design
the SQL is built from. A snapshot test holds each output for one difficult design.

`apps/web/src/features/schemas/lib/import` reads Prisma, Drizzle and SQL files in
the browser. It never runs them. Each reader gives the same statements as the SQL
parser, so names, links and what gets left out are handled in one place.

Whatever Relatrix writes for Prisma and Drizzle, it has to read back the same.

## Alternatives
- **The TypeScript compiler for Drizzle files.** Reads everything, but is several
  megabytes for the browser. The reader knows only what tables are written with.
- **Running the file.** Most exact, and runs a stranger's code.

## Consequences
- Drizzle tables built by the user's own functions are not understood. They are
  named in the list of what is different.
- The snapshots prove only that nothing changed. Before accepting a new one, run
  the files through the real tools on PostgreSQL and MySQL.
- Django deletes linked rows itself, so its migrations put no `ON DELETE` in the
  database.
