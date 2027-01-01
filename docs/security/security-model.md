# Security model

What protects users' data in Relatrix, where in the code each control lives,
and the rules new code must follow. Keep this file in step with the code.

## What we protect

1. **Users' schemas and jobs.** Each belongs to exactly one user. No user may
   read or change another user's.
2. **Credentials for users' databases.** Saved passwords, and the access the
   API has when it connects to those databases.
3. **Accounts.** Passwords, sessions and tokens.
4. **Relatrix's own network.** The API opens connections to hosts users name;
   it must not be usable to reach internal services.

## Ownership (tenancy)

- Every query for a user's data filters by `userId`, or by a parent row that
  was checked for that user in the same request.
- Schema children are scoped to their schema, not just matched by id. Column
  writes filter through the column's table (`columnInSchema` in
  `SchemasService`); new columns and relationships must name tables and
  columns of the same schema (`assertTableInSchema`,
  `assertEndpointsInSchema`).
- `PUT /schemas/:id` (auto-save) upserts by id, so it first refuses any id
  that belongs to another schema (`assertReplaceIdsBelongTo`).
- A write that matches no row returns 404, never 200.
- A proposal is decided only by the owner of its schema.
- Kept versions are read only through `SchemaVersionsService`, which checks
  their schema's owner. A version's ID alone gives nothing.
- Importing, generation and migration check that a `connectionId` belongs to the user
  before connecting. The WebSocket gateway checks job ownership before a
  client joins a job's room.

## Authentication and sessions

Code: `apps/api/src/modules/auth`, `apps/api/src/common/auth`.

| Control | How |
| --- | --- |
| Passwords | bcrypt, 12 rounds. Sign-in runs bcrypt even for unknown emails, so timing doesn't reveal which emails exist. |
| Access token | JWT, HS256 only, 15 minutes. Claims: `sub`, `jti`, `type: 'access'`, `ver`, `rtjti`. |
| Refresh token | JWT, 7 days, `type: 'refresh'`. Accepted only by `POST /auth/refresh`. Recorded in Redis as `rt:<jti>`. Each use exchanges the record for the next token's, in one step. If the answer got lost on the way, the same token works again for 60 seconds, but only until the token it was exchanged for is used or signed out. The web app ends a session only when the API refuses the token, not when it can't be reached. |
| One check for every transport | `AccessTokenVerifier` checks type, sign-out list, user and `ver`. Both `JwtStrategy` (HTTP) and the generation gateway (WebSocket) use it. The socket takes the token from the handshake `auth` payload only, never the query string. |
| Sign-out | Adds the access token's `jti` to `bl:<jti>` until it expires, and deletes the paired refresh token. |
| Password change or reset | Increments `users.token_version`. Every token carries the version it was issued under, so all existing sessions end. Change-password returns a new session for the caller. |
| Reset emails | Sent in the background, and a failure is only logged, so the answer doesn't show whether the account exists. The token is never logged outside development. |
| Reset tokens | 32 random bytes, stored as SHA-256, valid 60 minutes, claimed atomically so each works once. `forgot-password` answers the same for known and unknown emails. |
| Confirming an email | The link holds a JWT of type `confirm-email`, valid 24 hours, for one user and one address. It opens no session, and stops working when that address is neither the user's nor the one they want to change to. It is sent through the server's own mail server, never the user's, who could read it there. The page confirms on a click, as mail programs open links to check them. |
| Changing the email | Needs the password, as password resets go to that address and a stolen session must not be able to redirect them. The old address counts, for signing in and for password resets, until the new one is confirmed. |
| Deleting the account | `POST /account/delete` needs the password. See [Deleting an account](#deleting-an-account). |
| Rate limits | `@Throttle` per route (`common/security/throttler.config.ts`): sign-up 10, sign-in 5, forgot-password 3, reset-password 5, change-password 5, confirm-email 10, sending it again 3, profile changes 5, deleting the account 5, refresh 30, credentials reveal 10 per minute per IP. An IPv6 /64 counts as one address. Counted in Redis (`tl:<key>`), so all API processes share the limits. While Redis can't be reached, each process counts on its own. |

Until they confirm their address, users can't use routes marked
`@ConfirmedEmail()`: saving or testing a connection, connecting a service,
sharing a recipe and making an access key (403, `EMAIL_NOT_CONFIRMED`). Put it
on every new route that reaches another server, person or program. A server
without `SMTP_URL` can't send the link, so it asks nobody. Accounts from before
migration `0010` count as confirmed. Why:
[decision 0015](../decisions/0015-accounts-and-privacy.md).

### Deleting an account

Code: `apps/api/src/modules/account`.

- One transaction locks the user's row, deletes the files of their jobs and
  then the row. Everything else goes with it, so **every table with users' data
  must reference `users` with `ON DELETE CASCADE`**. A test checks each one.
- When a file can't be deleted, nothing is, and the user is told to try again.
- Sessions, access keys and sockets that are opened later end at once, because
  each looks for the user. A job or Lab run that is going stops at its next
  write, and deletes the file it was making.
- What stays: rows in the user's own databases, recipes that others copied,
  backups and logs.

## Users' databases

Code: `apps/api/src/integrations/target-db`, `apps/api/src/common/security`.

- Connections are opened only through `DbDriverFactory`. It decrypts the
  password and runs the SSRF guard.
- The SSRF guard (`ssrf-guard.ts`) resolves the host and rejects it if any
  address is loopback, private, link-local, CGNAT, multicast, reserved, NAT64
  or 6to4, or a known metadata host name. The driver then dials **the address
  that was checked**, not the name, so a second DNS answer can't redirect it
  (DNS rebinding). Local addresses are allowed only where `NODE_ENV` is set to
  `development`. TLS keeps the original name for SNI and for checking the
  certificate.
- With SSL on, the server's certificate and host name are checked, on both
  databases. `sslAllowSelfSigned` turns that off for one connection; it is off
  by default. PostgreSQL connections saved before the setting existed have it
  on, because they were never checked (migration `0003`).
- Reading a database's tables runs only fixed `SELECT`s on its catalog.
- Before rows are written into a database, fixed `SELECT`s read how many rows
  its tables hold and their highest keys, so that new rows fit beside them.
- An update of a database runs only what the user reviewed: it carries a
  fingerprint, and a different result is refused (409). Changes that delete
  data also need `allowDataLoss`. Tables and columns the design never had are
  never dropped.
- Saved passwords are encrypted with AES-256-GCM (`CryptoService`) using
  `ENCRYPTION_KEY`. Responses never include them, except
  `GET /connections/:id/credentials`, which returns the owner's password on
  purpose and is rate-limited.

- A live run writes to a user's database for up to an hour. It has a time and a
  row limit, one at a time for each user, and only updates and deletes rows it
  inserted, by their key.

## Users' SQL in the sandbox

Code: `apps/api/src/integrations/sandbox`, `apps/api/src/modules/lab`. Why:
[decision 0008](../decisions/0008-sandbox-databases.md).

- Queries, policies and a design's default expressions run on a server that
  holds nothing else. The API does not start if that is its own server.
- They run as roles without any rights outside one throwaway database. The
  superuser never touches a table there. Don't add a way to get one.
- Tested queries run one statement at a time (extended protocol), read-only,
  as a role that can only read, for at most 10 seconds.
- A rehearsal reads the real database's table sizes, and counts rows, in
  read-only mode with a 10-second limit. No row leaves it.
- Give the server no access to your network: it runs code from users.

## What users connect

Code: `apps/api/src/modules/integrations`. Why:
[decision 0009](../decisions/0009-user-integrations.md).

- AI keys and test server addresses are encrypted like saved passwords, and no
  endpoint returns them: only the last four characters, or the host and user.
- An AI key is sent to its provider's fixed address and nowhere else. Redirects
  are refused, because they would take the key along.
- A test server goes through the SSRF guard on every use, and only the host,
  port, user, password, database and `sslmode` of its address are read: the
  driver would open files on our server for some other options.
- It is refused when it holds other databases, or is Relatrix's own server.
- Connecting a mail server needs the account's password, because password reset
  links go through it and a stolen session must not be able to redirect them.
  It is saved once it has taken a test email to the account's address. It needs
  TLS with a valid certificate. If it fails later, the server's own is used.
- A Sentry DSN must be `https`, and redirects are not followed. It gets failed
  generations and Lab runs, server errors on that user's requests and crashes
  in their browser (20 a minute at most), with the text the app showed them.
  Never our stack traces or log lines. What a database said can quote a value,
  which the form says before they connect it.
- Mail servers and Sentry hosts go through the SSRF guard on every use, and are
  dialled at the address it checked. Their own answers are not shown.
- Local addresses are allowed only when `NODE_ENV` is set to `development`.
  Set it to `production` on every server that others can reach.

## What AI services get, and give back

Code: `apps/api/src/integrations/ai`, `apps/api/src/modules/assistant`. Why:
[decision 0010](../decisions/0010-ai-assistant.md).

- They are called only when the user asks, with that user's key. The server's
  own environment can't replace the key or the address.
- They get a description the user typed, or names and types of tables and
  columns. Never rows, default values, value lists or connections.
- Their answers are untrusted. They must match a schema, names are made plain
  identifiers, defaults must be plain values, and none of it is run as SQL.
- Nothing they answer is saved until the user adds it.
- Their error texts are neither shown nor logged: they can repeat the request.

## What coding assistants can do

Code: `apps/api/src/modules/access-keys`, `mcp`, `proposals`. Why:
[decision 0011](../decisions/0011-coding-assistants.md).

- An access key is 32 random bytes, shown once and stored as SHA-256. It is read
  from the `Authorization` header only, as addresses end up in logs.
- It opens `/api/mcp` and nothing else, and a session's token does not open that.
- It ends when it expires, when it is deleted, and when the password changes.
- It names its schemas. Proposing, generating and each database are off by
  default. Every call checks the key's limits and the user's ownership.
- An assistant's SQL is parsed into the design and never run. Defaults that are
  expressions are left out. Nothing changes until the user accepts.
- It never gets rows of a user's database, connection details or passwords. When
  filling a database fails, it does not get the database's own message, which
  can quote rows.
- Limits: 20 keys for each user, 20 waiting proposals for each schema, and 3
  running jobs.

## Files that users import

- Prisma, Drizzle and SQL files are read in the browser, up to 5 MB, and never
  run. The API gets the design, and checks it like any other.

## The seed command and action

- Both refuse to drop tables on another computer without a second yes.
- Neither repeats the database's address in a message. The action also asks
  GitHub to hide it and its password in the log.

## Shared recipes

- A link holds 192 random bits, and needs an account to open. It shows the
  design and the settings, not who made it. Its owner can switch it off.
- A recipe has no connection and no password in it.

## Input and output

- Every body is validated by its Zod schema from `@relatrix/contracts`
  (`ZodValidationPipe`). Every id in a path goes through `ParseUUIDPipe`.
- Fake data providers are looked up only among Faker's own functions, never
  inherited properties (`callFakerProvider` in `packages/engine`).
- Generated SQL escapes strings for its database: MySQL also needs
  backslashes doubled.
- Table and column names must be SQL identifiers of at most 63 characters.
  Generated SQL still escapes quote characters in names, and keeps display
  names inside their comments.
- Responses are built by presenters, field by field, so new database columns
  never leak by accident. Exports are left out of job responses and served
  only by the download routes.
- Avatar URLs must be `http` or `https`.
- Exports are files named after their job (`integrations/files`), in a folder or
  an S3 bucket that must not be public. Only the download route, which checks
  the job's owner, and an assistant's key that may generate can read them.
  Deleting a job deletes its file.
- The public health check reports up/down only; error text goes to the log.

## Error tracking

Code: `common/error-tracking.ts` (API), `lib/error-tracking.ts` (web).

- Sentry gets errors only: no traces, logs or session replays. Without a DSN
  it gets nothing.
- The SDK collects request bodies, headers, cookies, query strings, user
  details and local variables by default. `COLLECT_NOTHING` turns each off,
  and `scrubEvent` removes whatever still arrives.
- An error's message and stack trace are sent. Never put a user's data or a
  secret in an error message.
- Errors from users' own databases can quote their rows. Throw them as
  `ExpectedError`, which never reaches this Sentry. A user's own project gets
  it: see [What users connect](#what-users-connect).

## Web app

- The public `/security` page makes promises based on this file. Change both
  together. So does `/privacy`, which also has to stay true of what is stored,
  for how long, and who gets it.
- Pages under `(product)` ask search engines not to index them.
  `netlify.toml` sets the security headers for the whole site.
- A Content-Security-Policy limits what pages load and talk to: this site, the
  API, its WebSocket and Sentry (`lib/content-security-policy.ts`).
  - In the app, `proxy.ts` makes a nonce for each page and only scripts that
    carry it run. A new folder in `app/(product)` must be added to its matcher;
    `proxy.test.ts` fails if it isn't.
  - Public pages are built once, so they can't carry a nonce and allow inline
    scripts. Never show anything a user typed there.
  - A browser keeps the policy of the page it loaded first. Links from public
    pages into the app therefore load the page anew (`SiteLink`).
- Tokens are kept in `localStorage` (`AUTH_STORAGE_KEY`). Any XSS would expose
  them, so never render user content as HTML.
- Downloads go through the API client so they carry the token; never link to
  an API URL directly.

## Known limits and open decisions

| Item | Status |
| --- | --- |
| Credentials reveal returns a plaintext password | Owner-only and rate-limited. Could require the account password first. |
| A connection that accepts self-signed certificates can be intercepted on the path | The user's choice, per connection. Uploading the server's own CA certificate would be safer. |
| MySQL without SSL works only if the server doesn't need its public key fetched | On purpose: fetching it over a plain connection could give the password away. The user is told to turn on SSL. |
| Column defaults that look like expressions go into generated SQL as written | Affects only the user's own SQL and database. |
| Users run any SQL they like against their own connections | Intended. The SSRF guard is what keeps it to their hosts. |
| Styles in `style` attributes are allowed by the Content-Security-Policy | Components place things with them, and they can't carry a nonce. |
| Refresh-token reuse doesn't revoke the whole session family | A reused token is refused, but the session that already rotated it keeps working. |

## Checklist for new code

- [ ] The request schema and response type are in `@relatrix/contracts`.
- [ ] Every path id uses `ParseUUIDPipe`; every body uses `ZodValidationPipe`.
- [ ] Every query is scoped to the user, or to a parent checked in this request.
- [ ] Updates and deletes check that a row matched, and return 404 if not.
- [ ] The response is built by a presenter.
- [ ] Connections to users' databases go through `DbDriverFactory`.
- [ ] New `@Public()` routes have a `@Throttle` limit.
- [ ] There is a test for the case where another user tries it.

## Reporting a problem

Don't open a public issue for a security bug. Follow [SECURITY.md](../../SECURITY.md).
