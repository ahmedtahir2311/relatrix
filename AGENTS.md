# Relatrix monorepo

pnpm workspaces + Turborepo. Run commands from the repo root; see README.md for the full list.

- `apps/web`: Next.js 16 frontend. Read `apps/web/AGENTS.md` before changing it: this Next.js version has breaking changes, and its docs are in `apps/web/node_modules/next/dist/docs/`.
- `apps/api`: NestJS API (Drizzle, PostgreSQL, Redis, BullMQ, Socket.io).
- `packages/*`: shared workspace packages.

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

Rules:
- Add a dependency to the app that uses it (`pnpm --filter @relatrix/<app> add <pkg>`), not to the root.
- Never commit `.env` files or real secrets. Only `.env.example` files are tracked.
- Before finishing a change, run `pnpm typecheck`, `pnpm lint` and `pnpm test` from the root.
