# Roadmap

What is left to do, and the ideas that would set Relatrix apart. Update the
status here when something starts or ships.

Status: `idea` (not designed yet) · `designing` · `building` · `done`

## Order of work

1. Fix what is broken. Done December 2026: all 26 tests marked "BUG: …" pass.
2. Finish what is unfinished: see [Unfinished](#unfinished).
3. Build the first unique features, U1 to U15. Done December 2026, except
   publishing the action, U12.
4. Then the [next ten](#next-ten), designed one at a time, in the order listed
   there.

## Unique features

| #   | Feature                                    | What it gives users                                                                                                                                    | Status |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ |
| U1  | **Schemas that keep evolving**             | Import a live database, edit it on the canvas, see what changed, and get a safe `ALTER` migration                                                      | `done` |
| U2  | **Data that behaves like a real business** | Test data whose rows agree with each other, not random values per column                                                                               | `done` |
| U3  | **Describe an app, get a database**        | AI drafts the schema and matching test data from a sentence                                                                                            | `done` |
| U4  | **Test data with an answer key**           | Say what should be true ("revenue grows 8% a month, 5% of customers leave") and get data where it is, plus the right answers to check a report against | `done` |
| U5  | **Migration rehearsal**                    | Run a migration on a full-size throwaway copy first: how long it takes, what it locks, what it breaks                                                  | `done` |
| U6  | **See next year's slow queries**           | Fill the design to its future size, run your queries, and learn which ones slow down and which index fixes them                                        | `done` |
| U7  | **Data that tries to break your app**      | Rows chosen to find bugs: longest names, right-to-left text, leap days, parents with no children                                                       | `done` |
| U8  | **A database that is alive**               | New orders, edits and cancellations keep arriving, at any speed, so dashboards and jobs can be tested in motion                                        | `done` |
| U9  | **Tenant leak check**                      | Fill two tenants, sign in as one, and prove it can't reach the other's rows                                                                            | `done` |
| U10 | **Test data as a recipe**                  | A small file in the repo that gives every developer and every CI run the same database                                                                 | `done` |
| U11 | **Relatrix for AI assistants**             | Coding assistants design schemas and fill test databases through Relatrix, within limits you set                                                       | `done` |
| U12 | **A GitHub Action**                        | A few lines in a workflow fill the CI database from a recipe                                                                                           | `done` |
| U13 | **Test helpers**                           | `await seed(...)` in a Vitest or Jest test                                                                                                             | `done` |
| U14 | **Import from code**                       | Drop a Prisma, Drizzle or SQL file in and see the diagram                                                                                              | `done` |
| U15 | **More export formats**                    | Models for TypeORM, SQLAlchemy, Django and Laravel; diagrams as DBML and Mermaid                                                                       | `done` |

Left: publishing the action (U12). The npm package does the same in a workflow.

### Next ten

Proposed January 2027. None is designed yet, so the lists further down say what
each could do, not what was decided. They are in the suggested order of work.
Size compares them with each other: S, M or L.

| #   | Feature                                | What it gives users                                                                                                  | Builds on | Size | Status |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------- | ---- | ------ |
| U16 | **Designs that hold the whole schema** | Indexes, enums, checks, column lengths and keys over several columns, drawn, compared and exported like the rest     | U1, U14   | L    | `idea` |
| U17 | **Updates without downtime**           | Run the safer steps a rehearsal found on the real database, one at a time, with a way to stop                        | U5        | M    | `idea` |
| U18 | **Schema review on pull requests**     | A comment that says what a pull request changes in the database, and what could fail or lose data                    | U1, U12   | M    | `idea` |
| U19 | **Database check-up**                  | Connect a database and learn what is wrong with it: missing indexes, rows without a parent, numbers about to run out | U1, U6    | M    | `idea` |
| U20 | **Drift watch**                        | An email when a database no longer matches its design, with what changed                                             | U1        | S    | `idea` |
| U21 | **Test data shaped like production**   | Made-up rows with the proportions of the real ones, without copying a row                                            | U2, U10   | L    | `idea` |
| U22 | **Delete-a-person check**              | Proof that deleting a customer removes their personal data everywhere, and a list of where it stays                  | U9        | M    | `idea` |
| U23 | **Race finder**                        | Run two requests at the same moment in every order, and find the stock sold twice                                    | U5        | L    | `idea` |
| U24 | **Designing together**                 | Invite people to a design, as a viewer or an editor, and comment on a table                                          | U11       | L    | `idea` |
| U25 | **A small, safe copy of real data**    | A few customers with everything that belongs to them, and personal details replaced                                  | U21, U22  | L    | `idea` |

### Later: datasets

U26 to U34 are for data scientists, AI teams and people with data warehouses:
far more rows, patterns to find, and answers to check against. Each has a file
of its own in [datasets](datasets/README.md). All are `idea`.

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
- [x] Ready-made scenarios: ERP, global retail CRM, warehouse management, multi-tenant SaaS

It recognises columns by English names (`placed_at`, `unit_price`), so other
names get plain values. "Suggest" (U3) can choose fitting data for those.

### U3. Describe an app, get a database

Done December 2026. "Describe it" when making a schema, and "Suggest" in the
editor. How it works: [decision 0010](../decisions/0010-ai-assistant.md).

- [x] A sentence in, tables out, to look over before they are created
- [x] Suggest missing indexes, keys and tables for an existing schema
- [x] Fitting fake data for columns whose name says little

It needs the user's own key from Anthropic or OpenAI. It was tested against
stand-ins for both; try it once with a real key of each before announcing it.

### U4. Test data with an answer key

Done December 2026. In the Generate panel, under "With an answer key".

- [x] State facts about the data: growth, share of customers who leave, best seller
- [x] Generate rows that make those facts true, to the last cent
- [x] An answer key with each expected number and the SQL that proves it
- [x] Hidden cases to find: a duplicate payment, a fraud pattern, a missing day

To make an amount grow exactly, the price on an order line can differ from the
product's. The answers are for the job's own rows: an empty table is best.

### U5. Migration rehearsal

Done December 2026, for PostgreSQL. In the Lab. How it works:
[decision 0008](../decisions/0008-sandbox-databases.md).

- [x] Create a throwaway database at the size of the real one (up to 1,000,000 rows a table)
- [x] Run the migration there while other queries keep running
- [x] Report the time, the locks, and the rows that break a new rule
- [x] Suggest a safer way in steps, and rehearse the way back too

The Update button still runs everything at once. Running the safer steps from
Relatrix would be the next step: see [U17](#u17-updates-without-downtime).

### U6. See next year's slow queries

Done December 2026, on PostgreSQL. In the Lab.

- [x] Paste the queries the app runs, or send them from the SQL editor
- [x] Measure them at 1×, 10× and 100× the rows, and draw the curve
- [x] Try indexes and keep only those that help, with the measured gain
- [x] Mark the slow tables on the canvas

Every table grows alike, also ones that would stay small in real life.

### U7. Data that tries to break your app

Done December 2026. In the Generate panel, under "Difficult".

- [x] A "difficult data" switch that mixes such rows in, at a chosen share
- [x] Values at the limits of each column: longest, empty, zero, largest
- [x] Text that breaks layouts: right-to-left, emoji, very long words
- [x] Dates that break code: leap days, clock changes, year ends
- [x] Rows the database must refuse, to prove its rules work
- [x] A list of which row tests what

### U8. A database that is alive

Done December 2026, for PostgreSQL and MySQL. In the Lab.

- [x] Describe how a record lives: an order is placed, paid, shipped, returned
- [x] Keep writing changes to a connected database, live or sped up
- [x] Set a rhythm: quiet nights, busy Fridays, a sale
- [x] Stop, rewind and replay from the same seed

A record's life comes from its date columns and its list of statuses. At most
60 minutes and 600 rows a minute. It only changes rows it added itself.

### U9. Tenant leak check

Done December 2026. In the Lab.

- [x] Say whose rows they are: choose the table of tenants, and links lead to it
- [x] Fill two tenants with rows that are easy to tell apart
- [x] As one tenant, try to read, add, change and delete the other's rows
- [x] Report each leak, and write the row-level security rule that closes it

PostgreSQL only: MySQL has no row-level security. It tests the policies, not
the app: one that connects as the owner of the tables skips them.

### U10. Test data as a recipe

Done December 2026. "Save as a recipe" in the Generate panel. Why it needs no
access key: [decision 0007](../decisions/0007-engine-package.md).

- [x] One file with the schema version, the row counts, the language and the seed
- [x] A command that fills a local or CI database from it
- [x] A link that opens the same schema and data for a teammate
- [x] Types and seed files for Prisma and Drizzle

On npm as `relatrix`. The Prisma files are
for Prisma 6; version 7 moved the database address out of the schema.

### U11. Relatrix for AI assistants

Done December 2026. "New key" on the Integrations page. How it works:
[decision 0011](../decisions/0011-coding-assistants.md).

- [x] An MCP server: read a design, propose a change, generate data
- [x] Changes arrive as proposals on the canvas, to accept or refuse
- [x] Limits per key: which schemas and which connections, read-only by default
- [x] A log of what each assistant did

Tested with the official MCP client, not yet with Claude Code or Cursor
themselves. Signing in from the assistant (OAuth) instead of copying a key could
come later.

### U12. A GitHub Action

Done December 2026, not published. [How to use it](../guides/seeding-in-ci.md).

- [x] Fills a PostgreSQL or MySQL database from a recipe in the repository
- [x] Can check the recipe's answers, and hides the address in the log
- [ ] Publish it as `ahmedtahir2311/relatrix-action`

### U13. Test helpers

Done December 2026, on npm as `relatrix`. `await seed("shop.recipe.json", { url })`.

- [x] Works in Vitest, Jest and anything else that runs Node
- [x] Gives back the rows, so a test can use them
- [x] `pnpm package` makes one package, `relatrix`, tested in an empty project
- [x] Publish it on npm

### U14. Import from Prisma, Drizzle and SQL files

Done December 2026. "From your code" when making a schema. How it works:
[decision 0012](../decisions/0012-models-as-text.md).

- [x] Several files at once, by choosing or dropping them
- [x] Enums become values to pick from; Prisma's hidden join tables are added
- [x] A list of what a design can't hold

### U15. More export formats

Done December 2026. "Export" in the editor's menu, and `relatrix code`.

- [x] TypeORM, SQLAlchemy, Django and Laravel
- [x] DBML, and Mermaid diagrams for a README
- [x] Prisma and Drizzle without making a recipe first

### U16. Designs that hold the whole schema

A design holds tables, columns and links. The rest is lost on import and never
compared, so "no differences" can be wrong. Most ideas below get better with this.

- [ ] Indexes, also over several columns. "Suggest" and the query test can then add one to the design instead of giving SQL to run
- [ ] Column lengths, decimal precision and enums
- [ ] Unique keys, foreign keys and checks over several columns
- [ ] All of it in imports, comparisons, every export format and recipes
- [ ] Generated rows that keep to simple checks, such as `price > 0`

Hard part: it touches nearly every module. Ship it one kind at a time, indexes
first. Views, triggers and functions stay out.

### U17. Updates without downtime

The rehearsal already writes steps that block less. Today users copy them out.

- [ ] Run the steps from the Update panel, and see which one is running
- [ ] Give up on a lock after a few seconds and try again, so the app never queues behind it
- [ ] Stop, and go on later from the same step
- [ ] Fill a new column in small batches before it becomes required
- [ ] Offer it only after a rehearsal of the same changes

Hard part: the steps don't share a transaction, so a run can stop half-way. It
needs a stored record of what is done. PostgreSQL first, like the rehearsal.

### U18. Schema review on pull requests

- [ ] Read the Prisma, Drizzle or SQL files before and after the pull request
- [ ] One comment, updated with each push: what changes, how risky it is, and the SQL
- [ ] A Mermaid diagram of the tables that changed
- [ ] Fail the check on changes that lose data, unless a label allows them

It needs no account and no database, like the action. Hard part: the comparison
lives in the API and compares a design with a database. It has to move to the
engine and learn to compare two designs. Publish U12 first.

### U19. Database check-up

Useful on the first visit, before anything is drawn.

- [ ] Links without an index, indexes that repeat another, and tables without a primary key
- [ ] Columns that look like links but have no foreign key, and how many of their rows have no parent
- [ ] Number keys that are running out, with the date at the present pace
- [ ] Each finding with the SQL that fixes it, to rehearse first
- [ ] A report to download or send

Hard part: counting on a large live database must not slow it down. Use the
database's own statistics, set a time limit, and ask before reading whole tables.

### U20. Drift watch

- [ ] Compare chosen connections with their design every day
- [ ] An email or a webhook when something changed, and nothing when it did not
- [ ] Then choose: take the change into the design, or put the database back
- [ ] `relatrix drift` for CI, which fails when they differ

Hard part: nothing in the API runs on a schedule yet, and a watch opens saved
connections while the user is away. It should ask for a read-only user.

### U21. Test data shaped like production

- [ ] Measure a real database: how many orders a customer has, which statuses are common, how often a field is empty
- [ ] Show everything that was measured, to approve before it is kept
- [ ] Keep it in the recipe, so that CI gets the same shape without access to production
- [ ] Use the real sizes and shape in query tests and rehearsals, so that small tables stay small

Hard part: proportions can give someone away too. Leave out values that few rows
share, and never keep text from columns that could be personal.

### U22. Delete-a-person check

Privacy laws such as the GDPR give people the right to have their data deleted.
Few teams can show that their delete does it. In the Lab, beside the tenant check.

- [ ] Mark the columns with personal data, with suggestions from their names
- [ ] Fill a throwaway database where one person's details are easy to find
- [ ] Run the user's own delete SQL, then search every table for that person
- [ ] Report what stayed, and what was deleted that belonged to others
- [ ] A map of where personal data is kept, to download

It tests the database only. Files, logs, backups and other services stay out, and
the report has to say so: it is evidence for a review, not legal advice.

### U23. Race finder

Some bugs need two people at the same moment: the last ticket sold twice, a
balance that loses a payment. Ordinary tests don't find them.

- [ ] Paste the SQL of two requests, step by step, and a rule that must stay true
- [ ] Run them in a throwaway database in every order their steps can take
- [ ] Show the order that breaks the rule as a timeline, and any deadlocks
- [ ] Try the usual fixes (a row lock, a stricter isolation level, one statement) and show which hold

Hard part: the number of orders grows fast, so it needs a limit on steps. It
tests the SQL that was pasted, not the app. PostgreSQL only.

### U24. Designing together

Every design has one owner, and sharing a recipe gives a teammate a separate copy.

- [ ] Invite someone to a design as a viewer or an editor
- [ ] Comments on a table or a column
- [ ] Propose a change for the owner to accept, as assistants do now
- [ ] A read-only link to the diagram, for people without an account
- [ ] Later: see each other's cursor and edit at the same time

Hard part: every check in the API asks "is this yours?", and each has to become
"what may you do here?". Saved connections must stay with the person who added
them. This needs a security review of its own.

### U25. A small, safe copy of real data

For bugs that only real data shows.

- [ ] Choose some rows, such as 50 customers, and follow the links so that nothing is missing
- [ ] Replace names, emails and other personal details, the same way each time, so that links still match
- [ ] Refuse to start while a column that looks personal has no decision
- [ ] Write it to a test database or a file, and delete the working copy

Last on purpose. Relatrix has never copied real rows, and its public pages say
that none of the data is real. This needs a decision record and changes to those
pages first. It may fit better in the command, where rows never reach our server.

### Foundations

- **Throwaway databases**: done, for PostgreSQL. They need a server
  (`SANDBOX_DATABASE_URL`).
- **Large data**: done. A generation job makes up to 100,000 rows a table and
  500,000 in total, in a thread of its own, and keeps its export as a file. See
  [0013](../decisions/0013-large-generations.md).

## Unfinished

| Item                                   | Status                                                                                                |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| MySQL connections, migrations and data | `done`                                                                                                |
| Sending email (SMTP)                   | `done`; users connect their own under Integrations, `SMTP_URL` is an optional default                 |
| Language of generated data             | `done`                                                                                                |
| CI on every pull request               | `done`; starts with the first push                                                                    |
| Container images for both apps         | `done`, in `infra/docker/`                                                                            |
| Public pages                           | `done`: 14 pages, listed in `apps/web/src/app/sitemap.ts`. Terms of use are not written                |
| Email confirmation                     | `done`, where `SMTP_URL` is set                                                                       |
| Deleting an account                    | `done`, on the account page                                                                           |
| Hosting the web app                    | Netlify, set up in `apps/web/netlify.toml`; not deployed yet. See [deploying](../guides/deploying.md) |
| Hosting the API                        | Open: needs a host that runs Docker, PostgreSQL and Redis                                             |
| Error tracking                         | `done` with Sentry; users connect their own project, a DSN for the server is optional                 |
| Self-signed certificates               | `done`: a setting on each connection                                                                  |

## Known gaps

Done December 2026:

- [x] A network drop while the session is renewed no longer signs people out
- [x] Exports are kept as files, in a folder or an S3 bucket
- [x] 100,000 rows a table instead of 10,000
- [x] A Content-Security-Policy on every page
- [x] Rate limits shared by all API processes

Still open:

- Public pages allow inline scripts, because they are built once. See the
  [security model](../security/security-model.md#web-app).
