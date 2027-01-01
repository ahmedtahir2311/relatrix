<p align="center">
  <img src="design/brand/logo/exports/relatrix-mark-512.png" alt="" width="88">
</p>

<h1 align="center">Relatrix</h1>

<p align="center">
  Draw your database. Fill it with data that fits.
</p>

<p align="center">
  <a href="https://github.com/ahmedtahir2311/relatrix/actions/workflows/ci.yml"><img src="https://github.com/ahmedtahir2311/relatrix/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" alt="Apache 2.0 license"></a>
  <a href="https://github.com/sponsors/ahmedtahir2311"><img src="https://img.shields.io/badge/sponsor-%E2%9D%A4-db61a2.svg" alt="Sponsor"></a>
</p>

Relatrix is an open source tool for designing PostgreSQL and MySQL databases on
a canvas, filling them with test data whose rows agree with each other, and
updating real databases safely. You run it yourself.

![The Relatrix editor: four related tables on a canvas, with the panel that generates data open](docs/images/generate.webp)

## What it does

**Design**
- Draw tables and relationships, or start from a ready-made shop, SaaS, clinic or school.
- Import a live database, or a Prisma, Drizzle or SQL file.
- Export to SQL, Prisma, Drizzle, TypeORM, SQLAlchemy, Django, Laravel, DBML or Mermaid.

**Generate data**
- Orders come after their customer signed up, totals add up, and a few customers buy the most.
- Say what must be true ("revenue grows 8% a month") and get an answer key to check your reports against.
- Mix in values that break things: emoji, leap days, the longest names.
- Up to 100,000 rows a table, as SQL, CSV or JSON, or straight into your database.
- Save it all as a recipe: a small file that gives everyone the same rows.

**Change and test**
- Compare a design with a live database and review the `ALTER` statements before they run.
- In the Lab, rehearse an update on a full-size copy, find queries that will slow down, and check that tenants can't read each other's rows.

**Connect**
- Let coding assistants propose changes over MCP, within limits you set. Nothing changes until you accept.
- Draft a schema from a sentence, with your own AI key.

Relatrix is at v0.1. Expect rough edges, and please [report them](https://github.com/ahmedtahir2311/relatrix/issues).

## Look around without a backend

The web app has a demo mode. It runs in the browser on sample data, with no
API, database or Docker. You need Node 24+ and pnpm 11.

```bash
git clone https://github.com/ahmedtahir2311/relatrix.git
cd relatrix
pnpm install
NEXT_PUBLIC_ENABLE_MOCKS=true pnpm dev:web
```

Open <http://localhost:3000> and sign in as `demo@relatrix.dev` with the password
`demo1234`. Or click "Try the demo". The rows, files and exports it makes are
real. Databases, AI and the Lab are simulated, and your changes stay in your
browser. You can [put the demo online](docs/guides/deploying.md#only-the-demo)
on Netlify with one setting.

## Run all of it

You also need Docker, for PostgreSQL and Redis.

```bash
pnpm install

# 1. Start PostgreSQL, Redis and the Lab's test server, on this computer only
pnpm services:up

# 2. Create the settings files
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm secrets:gen          # paste what it prints into apps/api/.env

# 3. Create the tables, and a demo account if you like
pnpm db:migrate
pnpm db:seed              # sign in as demo@reelatrix.dev / demo1234

# 4. Start the web app and the API
pnpm dev
```

The web app is at <http://localhost:3000> and the API at
<http://localhost:3001/api>. If a port is taken, see
[infra/README.md](infra/README.md).

To put it online, follow [the deployment guide](docs/guides/deploying.md): the
web app is set up for Netlify, and the API is a Docker image.

## Fill a database from a recipe

Save a recipe in the Generate panel, then use it without the web app or the API:

```bash
pnpm build     # once
pnpm relatrix seed shop.recipe.json --url postgresql://postgres:password@localhost:5432/shop_dev
```

There is also a `seed()` function for tests, and a GitHub Action. Neither is
published yet, so for now they work inside this repository. See
[packages/cli](packages/cli/README.md) and
[seeding in CI](docs/guides/seeding-in-ci.md).

## What is in this repository

| Folder | What it is |
| --- | --- |
| [`apps/web`](apps/web/README.md) | The web app: Next.js 16 |
| [`apps/api`](apps/api/README.md) | The API: NestJS, PostgreSQL, Redis |
| [`packages/engine`](packages/engine/README.md) | Turns a design into rows, SQL and code |
| [`packages/contracts`](packages/contracts/README.md) | What the API and the web app agree on |
| [`packages/cli`](packages/cli/README.md) | The `relatrix` command and `seed()` |
| [`packages/action`](packages/action/README.md) | The GitHub Action |
| [`docs`](docs/README.md) | Architecture, security model, guides and decisions |
| [`infra`](infra/README.md), [`design`](design/README.md) | Local services and images; the logo and icons |

New to the code? Start with the [architecture overview](docs/architecture/overview.md).

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
has the commands, the tests and what a pull request needs. The
[roadmap](docs/plans/roadmap.md) lists what is open.

Found a security problem? Please don't open an issue: follow [SECURITY.md](SECURITY.md).

## Sponsor

Relatrix is free, and every feature is in this repository. If it saves you or
your team time, please consider sponsoring it. Sponsorship pays for the time to
fix bugs, review pull requests and build what is on the roadmap, and for hosting
a public version.

**[Become a sponsor on GitHub](https://github.com/sponsors/ahmedtahir2311)**

Can't sponsor? A star, a bug report or telling a colleague helps too.

## License

[Apache 2.0](LICENSE). Use it, change it and sell what you build with it. When
you pass the code on, keep the license and the [NOTICE](NOTICE) with it, and say
which files you changed. It also covers the contributors' patents.
