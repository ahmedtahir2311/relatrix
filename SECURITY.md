# Security policy

Relatrix holds the passwords of people's databases and writes to those databases,
so security reports are taken seriously.

## Report a vulnerability

Do not open a public issue. Report it privately, with
[the form on the Security tab](https://github.com/ahmedtahir2311/relatrix/security/advisories/new).
Include:

- what you found, and what someone could do with it,
- how to reproduce it,
- the version or commit you tested.

We confirm that we got it, work on a fix, and credit you when it is released,
unless you prefer not to be named. Please give us time to fix it before you
publish anything.

Only test on your own installation, with your own data.

## What counts

- Reading or changing another user's designs, jobs, connections or recipes.
- Getting a saved database password, an AI key, a token or a password reset link
  that isn't yours. Also when it shows up in a log, an error or a response.
- Making the server connect to its own network or to a cloud provider's metadata
  address, past the check on addresses.
- Getting out of the sandbox: from a query, a policy or a default value to another
  database, to files or to the server.
- Signing in without the password, or keeping a session after signing out or after
  the password changed.
- A coding assistant doing more than its access key allows, or changing a design
  that nobody accepted.
- Running a script in someone else's browser through a name, a recipe or a file.
- Deleting tables or rows without the confirmation that should come first.
- Rows, passwords or connections sent to anyone the user didn't connect.

## What doesn't

- The [known limits](docs/security/security-model.md#known-limits-and-open-decisions)
  that are already written down. A new way to use one does count.
- Running your own SQL against your own database: that is what the tool is for.
- An installation with `NODE_ENV=development` that others can reach. Local
  addresses are allowed there on purpose.
- The demo mode. It runs in the browser on sample data and has no server.
- Lists from a scanner, without a way to use what it found.

## Supported versions

| Version | Security fixes |
| --- | --- |
| The newest 1.x, and `main` | Yes |
| Anything older | No, please update |

If you run Relatrix yourself, you update it yourself. Choose **Watch**, then
**Custom**, then **Security alerts** on GitHub to hear about fixes.

## If you run Relatrix yourself

- Set `NODE_ENV=production` on every server that others can reach.
- Make your own `JWT_SECRET` and `ENCRYPTION_KEY` with `pnpm secrets:gen`. Keep a
  copy of the second: without it, saved passwords can't be read.
- Use HTTPS for the web app and the API.
- Give the sandbox server no way into your network, and nothing else to hold.
- Connect to your databases with a user that has only the rights it needs.

[The deployment guide](docs/guides/deploying.md) has the steps, and the
[security model](docs/security/security-model.md) says how everything is protected.

## For contributors

- Never commit secrets, `.env` files, real connection addresses or real people's
  data. Only `.env.example` files are tracked.
- Nothing scans for them yet, so look through your changes before you push.
- If you committed a real secret, replace it at once and tell a maintainer.
  Removing it in a later commit does not make it safe.
- Before you add an endpoint, go through the
  [checklist for new code](docs/security/security-model.md#checklist-for-new-code).

Relatrix is not affiliated with PostgreSQL, MySQL or the services you can connect
to it. Report problems in those to their own makers.
