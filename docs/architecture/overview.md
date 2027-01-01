# Architecture overview

Relatrix lets people design relational schemas on a canvas, generate
realistic data for them, and create those tables in their own PostgreSQL or
MySQL databases. Public pages explain it; the app itself needs an account.

## Parts

```
browser ──HTTP──▶ apps/web (Next.js 16)
   │
   ├──HTTPS /api/*──▶ apps/api (NestJS 11) ──▶ PostgreSQL   Relatrix's own data
   │                       │      │
   └──Socket.IO ──────────▶│      └──────▶ Redis        refresh tokens, sign-out list,
      /generation           │                            BullMQ queues, rate limits
                            └──▶ files               exports: a folder or an S3 bucket
                            └──▶ users' databases (PostgreSQL / MySQL)
                                 only through DbDriverFactory
                            └──▶ sandbox (PostgreSQL)   throwaway databases, a server of its own
```

| Part | Where | What it does |
| --- | --- | --- |
| Web app | `apps/web` | The UI. Talks to the API over HTTP and, for generation progress, Socket.IO. With `NEXT_PUBLIC_ENABLE_MOCKS=true` it is the demo: API calls are answered inside the page (`src/mocks`, on MSW handlers) and never sent. It makes rows with the real engine and keeps changes in `localStorage`. |
| API | `apps/api` | One NestJS process (a modular monolith): REST under `/api`, a Socket.IO namespace, and the BullMQ worker. Swagger at `/api/docs` in development and staging. |
| Contracts | `packages/contracts` | Request schemas (Zod), response types, the response envelope and the WebSocket events. Both apps import it, so they can't disagree about the API. |
| Engine | `packages/engine` | Turns a design into rows, SQL, answer keys, timelines, and models or diagrams as text. Opens no connections. Used by the API and the command. |
| Command | `packages/cli` | `relatrix`, and `seed()` for tests: fills a database from a recipe file, without the API. |
| Action | `packages/action` | The same as a GitHub Action, bundled into one file. |
| Design | `design` | Logo, icons and social images, and the script that exports them. |
| Infra | `infra` | Local Postgres and Redis, and helper scripts. |

## API modules

Each folder in `apps/api/src/modules` is a feature with its controller,
service and presenter, and an `index.ts` that is its only public entry.

| Module | Responsibility |
| --- | --- |
| `auth` | Sign-up, sign-in, refresh, sign-out, password change and reset. Issues and checks tokens (`AccessTokenVerifier`). |
| `users` | The user record. Used by `auth`; no routes of its own. |
| `schemas` | Schemas, tables, columns and relationships, plus validation. Kept versions, ready-made designs, importing a database, and the design as code (`GET /schemas/:id/code`). |
| `connections` | Saved connections to users' databases: test, query, reveal credentials. |
| `generation` | Data generation jobs: queued in BullMQ, progress over Socket.IO, exports (SQL, JSON, CSV). |
| `migration` | Builds `CREATE TABLE` SQL from a schema and either returns it as a file or applies it to a saved connection. Compares a schema with a database or a kept version, and updates the database with `ALTER` statements. Runs inside the request. |
| `recipes` | Recipes shared by link, and Prisma and Drizzle files. |
| `lab` | Background runs with a report: migration rehearsals, query tests and tenant checks in a throwaway database, and live data in a user's own. Two BullMQ queues. |
| `integrations` | What a user connects: an AI key, a server for throwaway databases, a mail server and a Sentry project, encrypted. |
| `assistant` | Asks the user's AI service for a draft of a schema, or for what one is missing. Saves nothing. |
| `access-keys` | Keys for programs, what each may do, and the log of what it did. `AccessKeyGuard` opens the routes for programs. |
| `proposals` | Changes that assistants suggest, until the user accepts or refuses them. |
| `mcp` | `/api/mcp`, the Model Context Protocol server for coding assistants. Takes access keys only. |
| `health` | `GET /api/health`: database and Redis status. Public. |

Shared code sits beside the modules: `common/` (auth guard, crypto, filters,
pipes), `integrations/` (users' databases, the sandbox, AI services, files, email, users' Sentry projects), `database/` (Drizzle
schema and migrations), `redis/`, `config/` (environment, validated at
startup). The import rules between them are in [AGENTS.md](../../AGENTS.md)
and enforced by `pnpm lint`.

## Web features

`apps/web/src/features/<name>` mirrors the API modules: `auth`, `schemas`,
`connections`, `generation`, `migration`, `recipes`, `lab`, `integrations`, `assistant`, `access-keys`, `proposals`. Each has `api/` (calls typed with
`@relatrix/contracts`), `hooks/` (TanStack Query), `components/`, `stores/`
(zustand) and `lib/`, and exports its public pieces from `index.ts`. Routes
in `src/app` only compose features. `marketing` is the exception: it holds
the public pages and has no API module.

`src/app` has two route groups, which don't show in addresses:

| Group | Pages | Notes |
| --- | --- | --- |
| `(marketing)` | `/`, `/features`, `/schema-designer`, `/import-export`, `/test-data`, `/database-changes`, `/find-problems`, `/coding-assistants`, `/examples`, `/teams`, `/open-source`, `/self-hosting`, `/security` | Static and indexed. Never calls the API. Reads the stored session only to offer the dashboard to someone signed in. |
| `(product)` | `/dashboard`, the other app pages and the sign-in pages | Wrapped in `Providers`; not indexed. `(app)` inside it needs a session. |

The sample rows and SQL on the public pages came from the real generator.
If its output changes, make them again
(`features/marketing/lib/`: `sample-data.ts`, `scene-data.ts`, `examples-data.ts`, `findings-data.ts`, `code-data.ts`, `receipt.ts`).

## A request, end to end

Saving a column, for example:

1. The column form validates its input with `createColumnSchema` from
   `@relatrix/contracts`, the same schema the API uses.
2. `features/schemas/api` sends `POST /api/schemas/:id/columns` with the
   access token. `lib/api-client.ts` refreshes the token on a 401 and retries
   once.
3. In the API, the global `ThrottlerGuard` and `JwtAuthGuard` run first.
   `ParseUUIDPipe` checks the id and `ZodValidationPipe` the body.
4. `SchemasService` checks that the schema belongs to the user and that the
   table belongs to the schema, then writes with Drizzle.
5. The controller returns the contract type, built field by field by
   `schema.presenter.ts`, and `TransformInterceptor` wraps it as
   `{ success, message, data }`. Errors come back as
   `{ success: false, error: { code, message, details } }`.

## Updating a database, end to end

1. `POST /api/migration/compare` reads the database's tables
   (`integrations/target-db/db-snapshot.ts`) and compares them with the
   design (`modules/migration/compare`). It answers with the changes, how
   risky each is, and the SQL.
2. The user reviews them. Changes that delete data need a separate yes.
3. `POST /api/migration/update` compares again, refuses if the result is not
   the one reviewed, runs the SQL, and keeps the design as a version.

Why it works this way: [decision 0006](../decisions/0006-updating-databases.md).

## Generation, end to end

1. `POST /api/generation/start` stores a job and queues it in BullMQ.
   `planRowCounts` first fits the row counts to the relationships, and the
   estimate says where it changed them.
2. `GenerationProcessor` starts a thread for the job (`generation.runner.ts`), so
   that the API keeps answering. The thread builds rows with Faker in dependency order (parents
   before children), then hands over the export or the `INSERT`s a piece at a
   time. The processor writes them to a file, or into the user's database. The rules are in
   `packages/engine/src/generate`: `parents.ts` spreads children unevenly within
   their limits, `realism.ts` puts dates in order and adds up totals, `facts.ts`
   makes the user's facts true, `difficult.ts` mixes in values that break things. It goes by column names, and never changes a
   column whose fake data the user chose.
3. Progress goes out on the `generation` Socket.IO namespace to the job's
   room. Clients join it with `subscribe`; the gateway checks that the job is
   theirs.
4. What the rows contain, such as an answer key, is stored as the job's report
   (`GET /api/generation/jobs/:id/report`).
5. The export goes to the `FileStore` (`integrations/files`) and is streamed from
   `GET /api/generation/jobs/:id/export` with the access token.

Limits, and why it works this way: [decision 0013](../decisions/0013-large-generations.md).

## A lab run, end to end

1. `POST /api/lab/runs` stores a run and queues it. A user has at most one of
   each kind at a time.
2. `LabProcessor` asks `SandboxService` for a throwaway database, fills it and
   does the work (`modules/lab/runs`). `LiveProcessor` instead writes to the
   user's database, a change at a time, from a story worked out beforehand.
3. The page asks for the run every second. A stopped run is noticed at its next
   step, and a server that stops ends its runs first.
4. A live run stores its script, so its rows can be found and deleted again.

## A change by a coding assistant, end to end

1. The user makes an access key on the Integrations page, and gives it to the
   assistant.
2. The assistant calls `propose_change` at `/api/mcp` with SQL. `AccessKeyGuard`
   finds the key, and `McpService` offers only the tools it allows.
3. `applyProposal` from `@relatrix/contracts` reads the SQL into a copy of the
   design. If that changes nothing, the assistant is told why. Otherwise the
   proposal is stored; the design stays as it was.
4. The editor asks for proposals every ten seconds, and shows a button when one
   waits. Accepting runs the same `applyProposal` on the design as it is then,
   and saves it like any edit.

Why it works this way: [decision 0011](../decisions/0011-coding-assistants.md).

## Errors

Unexpected errors in either app go to Sentry when a DSN is set: 5xx answers
and failed jobs from the API, crashes from the web app. What is left out is in
the [security model](../security/security-model.md#error-tracking).

## Data stores

- **PostgreSQL** (Drizzle, `apps/api/src/database`): users, schemas, tables,
  columns, relationships, kept versions, shared recipes, lab runs, access keys (hashed) with their log, proposals, saved connections (passwords encrypted with
  AES-256-GCM), generation and migration jobs, reset tokens.
- **Redis**: refresh-token records (`rt:<id>`), signed-out access tokens
  (`bl:<id>`), rate-limit counters (`tl:<key>`) and the BullMQ queues. Losing
  Redis signs everyone out and drops queued jobs; nothing else is lost.
- **Files**: exports, as `exports/<job id>` in `FILES_DIR` or an S3 bucket. Jobs
  from before December 2026 still have theirs in PostgreSQL.

## Further reading

- [Security model](../security/security-model.md)
- [Deploying](../guides/deploying.md)
- [Roadmap](../plans/roadmap.md)
- [Decisions](../decisions/README.md)
