# Roadmap

What is left to do, and the ideas that would set Relatrix apart. Update the
status here when something starts or ships.

Status: `idea` (not designed yet) · `designing` · `building` · `done`

## Order of work

1. Fix what is broken. Done December 2026: all 26 tests marked "BUG: …" pass.
2. Finish what is unfinished: see [Unfinished](#unfinished).
3. Then the unique features below, designed one at a time.

## Unique features

| # | Feature | What it gives users | Status |
| --- | --- | --- | --- |
| U1 | **Schemas that keep evolving** | Import a live database, edit it on the canvas, see what changed, and get a safe `ALTER` migration | `done` |
| U2 | **Data that behaves like a real business** | Test data whose rows agree with each other, not random values per column | `done` |
| U3 | **Describe an app, get a database** | AI drafts the schema and matching test data from a sentence | `idea` |
| U4 | **Test data with an answer key** | Say what should be true ("revenue grows 8% a month, 5% of customers leave") and get data where it is, plus the right answers to check a report against | `idea` |
| U5 | **Migration rehearsal** | Run a migration on a full-size throwaway copy first: how long it takes, what it locks, what it breaks | `idea` |
| U6 | **See next year's slow queries** | Fill the design to its future size, run your queries, and learn which ones slow down and which index fixes them | `idea` |
| U7 | **Data that tries to break your app** | Rows chosen to find bugs: longest names, right-to-left text, leap days, parents with no children | `idea` |
| U8 | **A database that is alive** | New orders, edits and cancellations keep arriving, at any speed, so dashboards and jobs can be tested in motion | `idea` |
| U9 | **Tenant leak check** | Fill two tenants, sign in as one, and prove it can't reach the other's rows | `idea` |
| U10 | **Test data as a recipe** | A small file in the repo that gives every developer and every CI run the same database | `idea` |
| U11 | **Relatrix for AI assistants** | Coding assistants design schemas and fill test databases through Relatrix, within limits you set | `idea` |

U3 would get new users started. The order of the rest is not decided; it
depends on who Relatrix is mainly for.

U4 to U11 were added in December 2026. They share one strength: Relatrix knows
both the design and the data, so it can test one against the other. The
suggested order is U10, U7, then U4:

- **U10** is the smallest, because a job already has a seed.
- **U7** needs little beyond today's generator.
- **U4** is the most distinctive, and builds on U2.

A quick search in December 2026 found no tool that does U4 or U8, though it
was not a full market study. U9 and U11 exist elsewhere; their value here is
that the design and the data are already in one place.

### U1. Schemas that keep evolving

Done December 2026. How it works: [decision 0006](../decisions/0006-updating-databases.md).

- [x] Import the tables, keys and relationships of a connected database
- [x] Compare the design with the database and list the differences
- [x] Write `ALTER` statements for the differences (PostgreSQL and MySQL)
- [x] Warn before anything that loses data: dropped columns, narrower types
- [x] Keep past versions of a schema, to compare and go back to

Left out, because a design can't hold them yet: column lengths, keys over
several columns (other than primary keys), enums, checks and views.

### U2. Data that behaves like a real business

Done December 2026.

- [x] Times in order: an order comes after its customer signed up
- [x] Totals that add up: an order's total is the sum of its lines
- [x] Uneven spread: a few customers place most of the orders
- [x] Respect the minimum and maximum children set on a relationship
- [x] Ready-made scenarios: online shop, SaaS, clinic, school

It recognises columns by English names (`placed_at`, `unit_price`), so other
names get plain values. U3 could help there.

### U3. Describe an app, get a database

- [ ] A sentence in, a schema on the canvas out, to edit before saving
- [ ] Suggest missing indexes, keys and tables for an existing schema
- [ ] Fitting fake data for columns whose name says little

### U4. Test data with an answer key

A wrong total on a dashboard looks just like a right one. With random data
nobody knows what the number should be.

- [ ] State facts about the data: growth, share of customers who leave, best seller
- [ ] Generate rows that make those facts true, to the last cent
- [ ] An answer key with each expected number and the SQL that proves it
- [ ] Hidden cases to find: a duplicate payment, a fraud pattern, a missing day

Needs: U2.

### U5. Migration rehearsal

A change that is instant on an empty database can block a large one for
minutes ([an example](https://hackernoon.com/our-postgresql-migration-took-14-milliseconds-in-ci-and-19-minutes-in-production)).

- [ ] Create a throwaway database at the size of the real one
- [ ] Run the migration there while other queries keep running
- [ ] Report the time, the locks, and the rows that break a new rule
- [ ] Suggest a safer way in steps, and rehearse the way back too

Needs: U1, and the two [foundations](#foundations) below.

### U6. See next year's slow queries

- [ ] Paste the queries the app runs, or pick them from the SQL editor
- [ ] Measure them at 1×, 10× and 100× the rows, and draw the curve
- [ ] Try indexes and keep only those that help, with the measured gain
- [ ] Mark the slow tables on the canvas

Needs: uneven spread from U2, or the results mislead; both foundations.

### U7. Data that tries to break your app

- [ ] A "difficult data" switch that mixes such rows in, at a chosen share
- [ ] Values at the limits of each column: longest, empty, zero, largest
- [ ] Text that breaks layouts: right-to-left, emoji, very long words
- [ ] Dates that break code: leap days, clock changes, year ends
- [ ] Rows the database must refuse, to prove its rules work
- [ ] A list of which row tests what

### U8. A database that is alive

- [ ] Describe how a record lives: an order is placed, paid, shipped, returned
- [ ] Keep writing changes to a connected database, live or sped up
- [ ] Set a rhythm: quiet nights, busy Fridays, a sale
- [ ] Stop, rewind and replay from the same seed

Needs: U2. Writes to a user's database for a long time, so it needs a clear
stop button, a time limit and a row limit.

### U9. Tenant leak check

- [ ] Mark the column that says who owns a row
- [ ] Fill two tenants with rows that are easy to tell apart
- [ ] As one tenant, try to read, add, change and delete the other's rows
- [ ] Report each leak, and write the row-level security rule that closes it

PostgreSQL only: MySQL has no row-level security.
[rlsgrid](https://pypi.org/project/rlsgrid/) does this check on the command
line.

### U10. Test data as a recipe

- [ ] One file with the schema version, the row counts, the language and the seed
- [ ] A command that fills a local or CI database from it
- [ ] A link that opens the same schema and data for a teammate
- [ ] Types and seed files for Prisma and Drizzle

Needs: access keys for programs; today only a signed-in person can use the API.

### U11. Relatrix for AI assistants

- [ ] An MCP server: read a design, propose a change, generate data
- [ ] Changes arrive as proposals on the canvas, to accept or refuse
- [ ] Limits per key: which schemas and which connections, read-only by default
- [ ] A log of what each assistant did

Needs: access keys, as in U10. Tonic and Delphix offer MCP servers for test
data.

### Foundations

Two pieces of work that several ideas wait for.

- **Throwaway databases** (U5, U6; useful for U9). Relatrix would run them
  itself, apart from its own database, with limits on time, size and cost.
- **Large data** (U5, U6). A job makes at most 10,000 rows per table today and
  keeps its export in a database row. Both have to change.

## Unfinished

| Item | Status |
| --- | --- |
| MySQL connections, migrations and data | `done` |
| Sending email (SMTP) | `done`; needs `SMTP_URL` in each environment |
| Language of generated data | `done` |
| CI on every pull request | `done`; starts with the first push |
| Container images for both apps | `done`, in `infra/docker/` |
| Public pages | `done`: home, schema designer, test data, security. Pricing, privacy and terms need content |
| Hosting the web app | Netlify, set up in `apps/web/netlify.toml`; not deployed yet. See [deploying](../guides/deploying.md) |
| Hosting the API | Open: needs a host that runs Docker, PostgreSQL and Redis |
| Error tracking | `done` with Sentry; needs a DSN for each app |
| Self-signed certificates | `done`: a setting on each connection |

## Known gaps

Found while fixing the above, not started.

- One-to-one relationships: two generated children can get the same parent,
  so inserting fails if the foreign key is unique.
- After a direct seed into PostgreSQL, a `SERIAL` column's counter still
  starts at 1, so the next normal insert can hit an existing number.
- SQL typed into the schema editor: table-level `PRIMARY KEY`, `UNIQUE` and
  `FOREIGN KEY` lines are skipped without a message.
- If renewing the session fails because the network is down, the user is
  signed out.
- Exports are stored in the database row; large ones belong in file storage.
