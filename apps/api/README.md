# @relatrix/api

The API: NestJS 11, Drizzle, PostgreSQL, Redis, BullMQ and Socket.IO, in one process.

```bash
# From the repository root
pnpm services:up
cp apps/api/.env.example apps/api/.env    # then: pnpm secrets:gen
pnpm db:migrate
pnpm dev:api                              # http://localhost:3001/api
```

In development, `/api/docs` lists the endpoints and `/api/health` says whether
the database and Redis answer. [`.env.example`](.env.example) explains every
setting. The API checks them when it starts, and says what is missing.

- What each module does: [architecture overview](../../docs/architecture/overview.md)
- Before adding an endpoint: [security model](../../docs/security/security-model.md)
- Changing tables: [database changes](../../docs/guides/database-changes.md)
- Integration tests: [CONTRIBUTING.md](../../CONTRIBUTING.md#integration-tests)
