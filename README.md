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
│   └── contracts/   what the API and the web app agree on (see AGENTS.md)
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
| `pnpm services:up` / `services:down` / `services:logs` | Start, stop or follow local Postgres and Redis |
| `pnpm secrets:gen` | Print a new `JWT_SECRET` and `ENCRYPTION_KEY` |
| `pnpm design:export` | Render the design sources and update the web app's icons |
| `pnpm db:migrate` / `db:seed` / `db:studio` | Drizzle commands for the API database |

To run any app script directly: `pnpm --filter @relatrix/api <script>`.

## Environment files

Each app reads its own env file: `apps/api/.env` and `apps/web/.env.local`. Only the `.env.example` files are committed. Never commit real secrets.

## History

`apps/web` was the `relatrix` repo and `apps/api` was the `relatrix-backend` repo. Both histories are preserved. Use `git log --follow <file>` for web files. For API history from before the import, use the file's old path with `--full-history`, for example `git log --full-history -- src/auth/auth.service.ts`.
