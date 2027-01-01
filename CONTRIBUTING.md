# Contributing to Relatrix

Thank you for helping. You don't need to ask before fixing a bug. For a new
feature, open an issue first, so that nobody builds something that won't fit.

## Ways to help

- Report a bug, with a small design or recipe that shows it.
- Fix one, or pick something from the [roadmap](docs/plans/roadmap.md).
- Make the docs clearer. If something confused you, it will confuse others.
- Send us a schema that breaks an import, an export or the generator.

## Conduct and license

Everyone follows the [code of conduct](CODE_OF_CONDUCT.md). By contributing you agree
that your work is released under the [Apache 2.0 license](LICENSE), and that you have
the right to give it. Don't copy in code or text that you may not license this way.

## Issues

Use the forms: one for bugs, one for ideas. Search first, in case it is there already.
Report security problems privately and never as an issue: see [SECURITY.md](SECURITY.md).
Never paste passwords, tokens, connection addresses or rows with real people in them.

## Set up

You need Node 24, pnpm and Docker. Follow "Run all of it" in the
[README](README.md#run-all-of-it). For changes to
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
| `pnpm package` | Makes the `relatrix` npm package in `packages/cli/build` |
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

They need `pnpm services:up`. They create five databases and empty them on every
run: `relatrix_test` and `relatrix_test_target` for the API, and `relatrix_cli`,
`relatrix_package` and `relatrix_action` for those packages. The three suites run at
the same time, so none may use another's database. Your own data is not touched.

If PostgreSQL or Redis isn't on its default port, say where it is:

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

## Code style

- TypeScript everywhere, in strict mode. `pnpm lint` checks the rest, and which folder
  may import from which.
- Write code that reads like the code around it. Prefer the simplest thing that works.
- A comment says why, not what. Delete one that repeats the code or is out of date.
- Text that users see is in plain language, and promises only what the app does.
- A decision that shapes the codebase gets a record in
  [docs/decisions](docs/decisions/README.md).
- Add a dependency to the app that uses it, not to the root:
  `pnpm --filter @relatrix/web add <package>`.

## Branches and commits

Branch from `main`, and name the branch after the work: `feat/<short-name>` for
something new, `fix/<short-name>` for a bug. For example `feat/export-dbml`.

Commit messages are `type: short message` or `type(scope): short message`:

- The types are `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `build` and `perf`.
- The scope is the part it touches, such as `web`, `api`, `engine` or `cli`.
- Say what it does, in a short line without a full stop. Explain why below it, if needed.

```
feat(engine): export to DBML
fix(web): keep the session when offline
docs: explain how to connect MySQL
```

No hook checks this on your computer, so please look before you push.

## Pull requests

1. Fork the repository and branch from `main`.
2. Keep one pull request to one subject. Under about 400 changed lines is easiest to
   review, not counting the lockfile. Split bigger work.
3. Run `pnpm typecheck`, `pnpm lint` and `pnpm test`. Run `pnpm test:integration` too if
   you touched the API's queries, the SQL we write, the command or the action.
4. Update the documentation that your change makes untrue.
5. Fill in the form: what changed, why, and how you checked it. Add a screenshot when it
   can be seen.

CI runs the same checks, the integration tests and the Docker images. It has to be
green before a review starts.

### Review

A maintainer reviews every pull request from others. Answer each comment, or change the
code, before it is merged. Reviewers take extra care with:

- who may see what: sign-in, sessions, access keys and every query for a user's data,
- `apps/api/src/common/security` and `apps/api/src/integrations`, where we connect to
  other people's servers,
- SQL that deletes or changes things in a user's database,
- migrations of our own database,
- the generator: a changed row breaks the promise that a recipe always gives the same.

A change that weakens a rule of the [security model](docs/security/security-model.md)
needs a decision record.

## Releases

Maintainers publish the npm package and the GitHub Action:
[Publishing](docs/guides/seeding-in-ci.md#publishing). If your change alters the command,
`seed()` or the rows of a recipe, say so in the pull request, since it decides the next
version number.

## Secrets

Never commit `.env` files or real secrets. Only the `.env.example` files are tracked. If
it happened anyway, follow [SECURITY.md](SECURITY.md#for-contributors).

## History

`apps/web` and `apps/api` were separate repositories once, and both histories
are kept. For web files use `git log --follow <file>`. For the API before the
import, use the old path: `git log --full-history -- src/auth/auth.service.ts`.
