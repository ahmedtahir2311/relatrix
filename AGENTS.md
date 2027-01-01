# Relatrix monorepo

pnpm workspaces + Turborepo. Run commands from the repo root; see CONTRIBUTING.md for the full list.

- `apps/web`: Next.js 16 frontend. Read `apps/web/AGENTS.md` before changing it: this Next.js version has breaking changes, and its docs are in `apps/web/node_modules/next/dist/docs/`.
- `apps/api`: NestJS API (Drizzle, PostgreSQL, Redis, BullMQ, Socket.io).
- `packages/contracts` (`@relatrix/contracts`): what the API and the web app agree on. Request schemas (Zod), response types, the response envelope and the WebSocket events.
- `packages/engine` (`@relatrix/engine`): turns a design into rows, SQL and code. It opens no connections and reads no environment. The generator's rules and their tests live here, not in the API.
- `packages/cli` (`@relatrix/cli`): the `relatrix` command, which fills a database from a recipe (`pnpm relatrix --help`), and `seed()` for tests. `pnpm package` makes the npm package `relatrix` from it: read `docs/decisions/0014-npm-package.md` first.
- `packages/action`: the same as a GitHub Action. Its bundle is built, not committed. See `docs/guides/seeding-in-ci.md`.
- `design/`: brand sources (SVG). `pnpm design:export` renders them and copies the icons into `apps/web`; edit the sources, never the copies.
- `infra/`: `compose/dev.yml` (local Postgres, Redis and the sandbox) and `scripts/`.
- `docs/`: `architecture/`, `security/` (read `security-model.md` and its checklist before adding an endpoint), `guides/`, `decisions/` (ADRs: add one for a decision that shapes the codebase), `plans/`.

## packages/contracts

- Change an endpoint's request or response here first, then make both apps compile. Don't redeclare these types in an app.
- Each request has `xxxSchema`, `XxxRequest` (what a client sends, `z.input`) and `XxxDto` (what the API gets after validation, `z.output`). Response types describe the JSON: dates are ISO strings, empty fields are `null`.
- The API validates bodies with these schemas through `ZodValidationPipe`. Every controller method declares its response type from this package and builds it with a presenter (`modules/*/*.presenter.ts`), so only listed fields leave the server.
- The database enums in `apps/api/src/database/schema` are built from the lists here (`DATA_TYPES`, ...). Changing one needs a migration.
- The apps use the built `dist/` of this package and of the engine. Turborepo builds it before every task in `turbo.json` (`dev`, `build`, `test`, `db:migrate`, ...); `pnpm dev` also rebuilds it on change. If you run one app's script directly, run `pnpm --filter @relatrix/contracts --filter @relatrix/engine build` first.

## apps/web layout

```
src/
├── app/            routes only: pages and layouts
│   ├── (marketing)/  public pages: static, indexed, never call the API
│   └── (product)/    the app and sign-in pages, inside Providers
├── features/       one folder per feature, named like the API modules
│   ├── auth/  schemas/  connections/  generation/  migration/  recipes/  lab/  integrations/  assistant/  access-keys/  proposals/
│   ├── marketing/       the public pages (no API module)
│   │   ├── api/         calls to the API (typed with @relatrix/contracts)
│   │   ├── hooks/       TanStack Query hooks and other hooks
│   │   ├── components/
│   │   ├── stores/      zustand stores the feature owns
│   │   ├── lib/         plain helpers and constants
│   │   └── index.ts     the feature's public API
├── components/     ui/ (shadcn), charts/, layout/ (the app shell)
├── hooks/  lib/  stores/   app-wide only: HTTP client, session, errors, UI state
└── mocks/          the demo: answers API calls inside the page (NEXT_PUBLIC_ENABLE_MOCKS)
```

Import rules, enforced by `pnpm lint` (`import/no-restricted-paths` in `apps/web/eslint.config.mjs`):
- From outside a feature, import only `@/features/<name>` (its `index.ts`). To share something, export it there.
- A new folder in `app/(product)` also goes in the matcher of `src/proxy.ts`, which sets the security policy. Links from public pages into the app use `SiteLink`.
- `components/ui`, `components/charts`, `hooks/`, `lib/` and `stores/` never import from `features/`.
- Code used by one feature lives in that feature, even if it looks generic. Move it out when a second feature needs it.

## apps/api layout

```
src/
├── modules/        one folder per feature: controller, service, dto, module
├── common/         shared building blocks
│   ├── auth/       JwtAuthGuard, @CurrentUser, @Public, token types
│   ├── security/   CryptoService (encrypts saved DB passwords), rate limits
│   └── filters/ interceptors/ pipes/ utils/
├── integrations/   external systems
│   ├── target-db/  drivers for users' own databases, behind the SSRF guard
│   ├── sandbox/    throwaway databases, for SQL that users wrote
│   ├── ai/         AI services, on the user's own key
│   ├── files/      where exports are kept: a folder or an S3 bucket
│   └── email/
├── database/       Drizzle schema, migrations, seed
├── redis/          Redis client
└── config/         env, validated once at startup
```

Import rules, enforced by `pnpm lint` (`import/no-restricted-paths` in `apps/api/.eslintrc.js`):
- A module imports another module only through its `index.ts`. To share something, export it there.
- `common/`, `config/`, `database/`, `redis/` and `integrations/` never import from `modules/`.
- `common/`, `config/`, `database/` and `redis/` never import from `integrations/`.
- Open connections to a user's database only through `DbDriverFactory` (`TargetDbModule`). It decrypts the credentials and runs the SSRF check.
- Run SQL that a user wrote only in a `Sandbox`, or in their own database. Read `docs/decisions/0008-sandbox-databases.md` before changing the sandbox.

- What a coding assistant may do goes in `modules/mcp`, behind the key's limits. It never changes a design itself: read `docs/decisions/0011-coding-assistants.md`.
- An export format goes in `packages/engine/src/code`. Run its output through the real tool on PostgreSQL and MySQL before accepting its snapshot.

Rules:
- Add a dependency to the app that uses it (`pnpm --filter @relatrix/<app> add <pkg>`), not to the root.
- Never commit `.env` files or real secrets. Only `.env.example` files are tracked.
- Before finishing a change, run `pnpm typecheck`, `pnpm lint` and `pnpm test` from the root.
