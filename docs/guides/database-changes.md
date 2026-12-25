# Changing the database

Relatrix's own database is managed with Drizzle (`apps/api/src/database`).
Migrations are SQL files generated from the TypeScript schema and committed.

## Steps

1. Edit the table in `apps/api/src/database/schema/<table>.ts`.
2. Generate a migration, named for the change:

   ```bash
   pnpm --filter @relatrix/api db:generate --name add_archived_at
   ```

   Review the SQL in `src/database/migrations/`. Drizzle sometimes reads a
   rename as a drop plus an add, which loses data; edit the SQL if so.
3. Apply it locally: `pnpm db:migrate`.
4. Update the presenter if the column belongs in a response, and the
   contract type with it.
5. Commit the schema change, the SQL file and `migrations/meta/` together.

## Enums

Enum values come from the lists in `packages/contracts/src/common.ts`. Adding
a value means changing the list, then generating a migration
(`ALTER TYPE ... ADD VALUE`). Removing or renaming a value needs a migration
written by hand, since existing rows may use it.

## Deploying

Run `pnpm db:migrate` (or `node dist/database/migrate` in the image) before
starting the new API version. Keep migrations backwards compatible for one
release where possible: add a column as nullable or with a default, ship the
code that uses it, and tighten it later.

## Don't

- Don't use `db:push` on shared databases. It changes the schema without a
  migration file.
- Don't edit a migration that is already applied anywhere; add a new one.
- Don't reset a database that holds real users' data: saved connection
  passwords can only be read with that environment's `ENCRYPTION_KEY`.
