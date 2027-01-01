# Changelog

What changed for people who use Relatrix, newest first. Versions follow
[semantic versioning](https://semver.org). A change to the rows that a recipe
gives is a new major version.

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
