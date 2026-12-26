# 0006. Update databases by comparing, and remember what was applied

- Status: Accepted
- Date: 2026-12-26

## Context
A migration could only create tables, or drop and build them again. To change
tables that hold data, Relatrix has to know what is different between a design
and a database, and write `ALTER` statements for it.

A database has no IDs from the design, only names. From names alone, a renamed
column looks like one that was dropped and one that is new, which would delete
its data. And a table that is not in the design may have been removed from it,
or may belong to another application.

## Decision
Compare the design with the database as it is now (`readSnapshot`), not with a
history of migration files. Alongside, keep the whole design each time it is
imported from a database or applied to one (`schema_versions`, with a key for
that database). `compareDesign` uses the last one as its base:

- Same ID, other name: a rename.
- In the base, not in the design: removed, so it is dropped, after a separate
  yes.
- In neither: never ours. It is left alone and mentioned.

The user reviews the changes first. The update carries a fingerprint of what
they saw, and is refused if comparing again gives anything else.

## Alternatives
- **A chain of migration files**, as in Prisma or Rails. It breaks when someone
  changes the database by hand, and the design is edited too often for it.
- **Names only, and ask about possible renames.** Works without a base, but a
  wrong answer deletes data.

## Consequences
- Changes made by hand in the database are found, not tripped over.
- Without a base (a database Relatrix never applied to), nothing is dropped and
  renames are not seen. Importing the database first gives it one.
- PostgreSQL updates run in one transaction. MySQL commits each statement, so
  a refused update can stop half-way; comparing again shows what is left.
- What a design can't say (lengths, composite uniques, enums, checks) is
  neither changed nor compared.
- At most 50 versions are kept for a schema, plus the last one for each
  database. Needs migration `0004_schema_versions`.
