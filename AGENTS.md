# Relatrix monorepo

pnpm workspaces + Turborepo. Run commands from the repo root; see README.md for the full list.

- `apps/web`: Next.js 16 frontend. Read `apps/web/AGENTS.md` before changing it: this Next.js version has breaking changes, and its docs are in `apps/web/node_modules/next/dist/docs/`.
- `apps/api`: NestJS API (Drizzle, PostgreSQL, Redis, BullMQ, Socket.io).
- `packages/*`: shared workspace packages.

Rules:
- Add a dependency to the app that uses it (`pnpm --filter @relatrix/<app> add <pkg>`), not to the root.
- Never commit `.env` files or real secrets. Only `.env.example` files are tracked.
- Before finishing a change, run `pnpm typecheck`, `pnpm lint` and `pnpm test` from the root.
