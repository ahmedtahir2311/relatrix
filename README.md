# Relatrix

Design relational database schemas visually, generate realistic test data, and migrate schemas to real PostgreSQL and MySQL databases.

## Repository layout

This is a pnpm + Turborepo monorepo.

```
relatrix/
├── apps/
│   ├── web/     @relatrix/web  Next.js 16 frontend          (http://localhost:3000)
│   └── api/     @relatrix/api  NestJS API + WebSocket server (http://localhost:3001/api); layout in AGENTS.md
├── packages/
│   ├── contracts/   what the API and the web app agree on (see AGENTS.md)
│   ├── engine/      turns a design into rows, SQL and code
│   ├── cli/         the relatrix command: fills a database from a recipe
│   └── action/      the same as a GitHub Action (docs/guides/seeding-in-ci.md)
├── design/      logo, icons, social images and the palette  (design/README.md)
├── infra/       local Postgres + Redis, helper scripts        (infra/README.md)
└── docs/        architecture, security model, guides, decisions (docs/README.md)
```

New here? Read [docs/architecture/overview.md](docs/architecture/overview.md).

The API is a single NestJS process (a modular monolith) backed by one PostgreSQL database and one Redis instance, which also drives the BullMQ job queue.

## Getting started

Requirements: Node 24+, pnpm 11, Docker.

```bash
pnpm install

# 1. Start Postgres and Redis (bound to 127.0.0.1 only)
pnpm services:up

# 2. Create local env files from the examples
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
#    then paste fresh secrets into apps/api/.env:  pnpm secrets:gen

# 3. Create the database tables (and optionally load demo data)
pnpm db:migrate
pnpm db:seed

# 4. Run both apps
pnpm dev
```

## Commands

Run from the repository root. Turborepo runs each task in every app that defines it.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run web and API in watch mode |
| `pnpm dev:web` / `pnpm dev:api` | Run one app |
| `pnpm build` | Production build of both apps |
| `pnpm lint` | Lint both apps |
| `pnpm typecheck` | Type-check both apps |
| `pnpm test` | Unit tests for both apps (Vitest for web, Jest for API) |
| `pnpm test:integration` | Tests of the running API. Needs `pnpm services:up` |
| `pnpm services:up` / `services:down` / `services:logs` | Start, stop or follow local Postgres, Redis and the sandbox |
| `pnpm services:mysql` | Start MySQL too, for the MySQL integration tests |
| `pnpm secrets:gen` | Print a new `JWT_SECRET` and `ENCRYPTION_KEY` |
| `pnpm design:export` | Render the design sources and update the web app's icons |
| `pnpm db:migrate` / `db:seed` / `db:studio` | Drizzle commands for the API database |

To run any app script directly: `pnpm --filter @relatrix/api <script>`.

### Integration tests

They create two databases, `relatrix_test` and `relatrix_test_target`, and empty them on every run; your own data is not touched. If Postgres or Redis isn't on its default port, say where it is:

```sh
TEST_REDIS_URL=redis://localhost:6381/15 pnpm test:integration
```

`TEST_DATABASE_URL` does the same for Postgres, and `TEST_SANDBOX_URL` for the sandbox. The database name must end in `_test`.

The MySQL tests are skipped unless `TEST_MYSQL_URL` says where a server is. CI always runs them.

```sh
pnpm services:mysql
TEST_MYSQL_URL=mysql://root:password@127.0.0.1:3306/relatrix_test_target pnpm test:integration
```

Every table in that database is dropped, so its name must end in `_test_target`.

### Tests named "BUG: …"

There are none right now. When you find a bug you can't fix yet, write one: it describes the right behaviour, and is marked `it.failing` (Jest) or `it.fails` (Vitest). Once you fix the bug the test run fails: change the marker to a plain `it`.

## Deploying

The web app is set up for Netlify and the API runs as a Docker image: follow [docs/guides/deploying.md](docs/guides/deploying.md). In production the API won't start without `SMTP_URL`, `EMAIL_FROM` and `WEB_APP_URL`.

What's planned next is in [docs/plans/roadmap.md](docs/plans/roadmap.md).

## Environment files

Each app reads its own env file: `apps/api/.env` and `apps/web/.env.local`. Only the `.env.example` files are committed. Never commit real secrets.

## History

`apps/web` was the `relatrix` repo and `apps/api` was the `relatrix-backend` repo. Both histories are preserved. Use `git log --follow <file>` for web files. For API history from before the import, use the file's old path with `--full-history`, for example `git log --full-history -- src/auth/auth.service.ts`.
