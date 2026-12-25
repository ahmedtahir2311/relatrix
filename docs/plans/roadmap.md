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
| U1 | **Schemas that keep evolving** | Import a live database, edit it on the canvas, see what changed, and get a safe `ALTER` migration | `idea` |
| U2 | **Data that behaves like a real business** | Test data whose rows agree with each other, not random values per column | `idea` |
| U3 | **Describe an app, get a database** | AI drafts the schema and matching test data from a sentence | `idea` |

U1 is the suggested first one: it makes Relatrix useful after the first day.
U2 sets the product apart, and U3 gets new users started. The order is not
decided; it depends on who Relatrix is mainly for.

### U1. Schemas that keep evolving

Today a migration can only create tables, or drop and recreate them.

- [ ] Import the tables, keys and relationships of a connected database
- [ ] Compare the design with the database and list the differences
- [ ] Write `ALTER` statements for the differences (PostgreSQL and MySQL)
- [ ] Warn before anything that loses data: dropped columns, narrower types
- [ ] Keep past versions of a schema, to compare and go back to

### U2. Data that behaves like a real business

Today every value is random on its own, and children are spread evenly over
their parents.

- [ ] Times in order: an order comes after its customer signed up
- [ ] Totals that add up: an order's total is the sum of its lines
- [ ] Uneven spread: a few customers place most of the orders
- [ ] Respect the minimum and maximum children set on a relationship
- [ ] Ready-made scenarios: online shop, SaaS, clinic, school

### U3. Describe an app, get a database

- [ ] A sentence in, a schema on the canvas out, to edit before saving
- [ ] Suggest missing indexes, keys and tables for an existing schema
- [ ] Fitting fake data for columns whose name says little

## Unfinished

| Item | Status |
| --- | --- |
| MySQL connections, migrations and data | `done` |
| Sending email (SMTP) | `done`; needs `SMTP_URL` in each environment |
| Language of generated data | `done` |
| CI on every pull request | `done`; starts with the first push |
| Container images for both apps | `done`, in `infra/docker/` |
| Somewhere to deploy to | Open: needs a choice of host |
| Error tracking | Open: needs a choice of service |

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
- MySQL over SSL works only with a certificate from a known authority. See
  [the security model](../security/security-model.md#known-limits-and-open-decisions).
- Exports are stored in the database row; large ones belong in file storage.
