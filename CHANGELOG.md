# Changelog

What changed for people who use Relatrix, newest first. Versions follow
[semantic versioning](https://semver.org). A change to the rows that a recipe
gives is a new major version.

## Unreleased

- Four new templates in place of the shop, SaaS, clinic and school: ERP (113 tables),
  global retail CRM (52), warehouse management (35) and multi-tenant SaaS (30).
  Designs you already made from the old ones stay as they are.
- Templates and code files have their own sections in the New schema window.
- Columns can have rules that keep linked rows in step, such as an invoice that belongs
  to the same tenant as its subscription. See `docs/guides/column-rules.md`. A recipe
  without such rules gives the same rows as before.

## 1.1.0

- The `relatrix` npm package is under the MIT license. Version 1.0.0 on npm stays
  under Apache 2.0. A recipe gives the same rows as before.
- Changing your email address asks for your password.

## 1.0.0

The first release.

### Design
- Draw tables and relationships on a canvas, or type SQL for the same design.
- Import from PostgreSQL, MySQL, Prisma, Drizzle or an SQL file.
- Export to SQL, Prisma, Drizzle, TypeORM, SQLAlchemy, Django, Laravel, DBML or Mermaid.

### Generate data
- Linked rows that agree with each other, up to 100,000 a table, in 18 languages and regions.
- Say what must be true, and get an answer key to check against.
- Save it all as a recipe, which gives the same rows on every computer.
- The `relatrix` command and `seed()` fill a PostgreSQL or MySQL database from a recipe.

### Change and test
- Compare a design with a live database, and review the statements before they run.
- The Lab rehearses an update, finds queries that will slow down, and checks that
  tenants can't read each other's rows.

### Connect
- Coding assistants propose changes over MCP, within limits you set.
- AI, email, error reports and a test server of your own, on the Integrations page.

### Your account
- Confirm your email address before you connect or share. Servers that send no email don't ask.
- Delete your account and everything in it, on the account page.
- A privacy policy in plain words, at `/privacy`.
