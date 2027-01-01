# Contributing to Relatrix

Thank you for helping. You don't need to ask before fixing a bug. For a new
feature, open an issue first, so that nobody builds something that won't fit.

By contributing you agree that your work is released under the [Apache 2.0 license](LICENSE),
and to follow the [code of conduct](CODE_OF_CONDUCT.md).

## Set up

Follow "Run all of it" in the [README](README.md#run-all-of-it). For changes to
the web app alone, the demo mode there is often enough.

## Where things go

- [AGENTS.md](AGENTS.md): the folders, and which may import from which. `pnpm lint` checks this.
- [Architecture overview](docs/architecture/overview.md): how the parts work together.
- [Adding a feature](docs/guides/adding-a-feature.md): an endpoint and its screen, step by step.
- [Database changes](docs/guides/database-changes.md): tables, columns and migrations.
- [Security model](docs/security/security-model.md): read its checklist before adding an endpoint.
- [Decisions](docs/decisions/README.md): why things are the way they are.

## Commands

Run them from the repository root. Turborepo runs each in every package that has it.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Run the web app and the API, and rebuild on change |
| `pnpm dev:web` / `pnpm dev:api` | Run one of them |
| `pnpm build` | Build everything |
| `pnpm typecheck` / `pnpm lint` / `pnpm test` | The checks every change must pass |
| `pnpm test:integration` | Tests against real databases; see below |
| `pnpm services:up` / `services:down` / `services:logs` | Start, stop or follow PostgreSQL, Redis and the sandbox |
| `pnpm services:mysql` | Start MySQL too, for its integration tests |
| `pnpm secrets:gen` | Print a new `JWT_SECRET` and `ENCRYPTION_KEY` |
| `pnpm db:migrate` / `db:seed` / `db:studio` | The API's own database |
| `pnpm design:export` | Render the logo and icons again |

To run a script of one package: `pnpm --filter @relatrix/api <script>`.

## Tests

Every change in behaviour needs a test. Unit tests sit beside the code
(`*.spec.ts` or `*.test.ts`).

### Integration tests

They need `pnpm services:up`. They create four databases and empty them on every
run: `relatrix_test` and `relatrix_test_target` for the API, `relatrix_cli` and
`relatrix_action` for those packages. The three suites run at the same time, so
none may use another's database. Your own data is not touched. If PostgreSQL or Redis isn't on its default port, say where it is:

```sh
TEST_REDIS_URL=redis://localhost:6381/15 pnpm test:integration
```

`TEST_DATABASE_URL` does the same for PostgreSQL, and `TEST_SANDBOX_URL` for the
sandbox. The database name must end in `_test`.

The MySQL tests are skipped unless `TEST_MYSQL_URL` says where a server is. CI
always runs them. Every table in that database is dropped, so its name must end
in `_test_target`:

```sh
pnpm services:mysql
TEST_MYSQL_URL=mysql://root:password@127.0.0.1:3306/relatrix_test_target pnpm test:integration
```

### Tests named "BUG: …"

There are none right now. When you find a bug you can't fix yet, write one: it
describes the right behaviour, and is marked `it.failing` (Jest) or `it.fails`
(Vitest). Once the bug is fixed the test run fails: change the marker to `it`.

## Pull requests

1. Fork the repository and branch from `main`.
2. Keep one pull request to one subject.
3. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`.
4. Update the documentation that your change makes untrue.
5. Say what changed and why. Add a screenshot when it can be seen.

Commit messages start with a type, as in `feat: export to DBML` or
`fix(web): keep the session when offline`.

Never commit `.env` files or real secrets. Only the `.env.example` files are tracked.

## History

`apps/web` and `apps/api` were separate repositories once, and both histories
are kept. For web files use `git log --follow <file>`. For the API before the
import, use the old path: `git log --full-history -- src/auth/auth.service.ts`.
