# 0008. Throwaway databases on a PostgreSQL server of their own

- Status: Accepted
- Date: 2026-12-26

## Context
Rehearsals (U5), query tests (U6) and tenant checks (U9) need a real database
that can be filled, broken and thrown away. All three run SQL that users wrote:
queries, policies, and the default expressions in a design.

## Decision
A second PostgreSQL server (`SANDBOX_DATABASE_URL`, version 15 or later). The
API refuses to start when it is the server that holds Relatrix's own data. For
each run, `SandboxService` makes a database with two roles that can reach
nothing else on the server, and drops all of it afterwards, also after an error
or when the time is up (10 minutes).

The superuser only makes and drops databases. It never touches a table in one:
a trigger hidden in a user's SQL would then run as superuser. The owner role
gets the one right it needs to fill tables quickly
(`GRANT SET ON PARAMETER session_replication_role`).

Rows past 5,000 a table are copies the database makes itself
(`multiplySql`), so a million rows take seconds and no memory in the API.

## Alternatives
- **Schemas in Relatrix's own database.** One mistake in the isolation would
  expose every user's data.
- **PGlite, in the API's process.** No server to run, but it has one connection,
  so it can't show who waits for whom.
- **A container for each run.** The best isolation, but the API would need the
  right to start containers, which is worth more to an attacker than a sandbox.

## Consequences
- One more service to host. Without it these three features are off, and say so.
- Runs go one at a time, so that they don't slow each other's measurements.
- PostgreSQL only. A MySQL design can be tested, but the numbers are
  PostgreSQL's.
- Rows are at most 1,000,000 a table. Disk is only limited by the server, so
  give it a volume of its own.
