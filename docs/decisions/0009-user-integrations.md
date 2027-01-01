# 0009. Integrations that users connect themselves

- Status: Accepted
- Date: 2026-12-27

## Context
The Lab needs a throwaway PostgreSQL server, and until now only whoever runs
Relatrix could give it one (`SANDBOX_DATABASE_URL`). AI features (U3, U11) will
need a key, and the bill for it should go to the person who uses it.

## Decision
A table with at most one row of each kind for a user (`integrations`). What may
be shown and the secret are separate columns; the secret is encrypted with
`CryptoService` and no endpoint returns it. Nothing is saved that was not
checked first: an AI key is tried at its provider, a test server is looked at.

A user's own test server is used before the shared one. It must be PostgreSQL
15 or later, give a superuser, and hold no other databases, because preparing
it changes who may connect to it. It is dialled at an address the SSRF guard
checked, on every run.

Email and error tracking work the same way since January 2027. A user's mail
server carries their own password resets, and their Sentry project gets what goes
wrong for them. Neither is required to run Relatrix. Connecting email asks for
the account's password.

Whoever runs the server can still set defaults in the environment (SMTP, Sentry,
the shared sandbox). `SMTP_URL` serves users who connected nothing. `SENTRY_DSN`
is for the server's own faults. The page shows whether they are set, never to
what.

## Alternatives
- **Editing the server's settings in the app.** Any user could then redirect
  everyone's email, and there is no administrator role to limit it to.
- **A saved connection as the test server.** Easy to point at a real database
  by mistake, which a run would then change.

## Consequences
- Without `SMTP_URL`, a user who connected no mail server can't reset a forgotten
  password. The page says so.
- Local addresses are only allowed where `NODE_ENV` is literally `development`.
- Most hosted databases give no superuser, so they can't be a test server.
- An AI key can be saved before anything uses it. The page says so.
