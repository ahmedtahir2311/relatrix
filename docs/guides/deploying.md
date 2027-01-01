# Deploying

The web app runs on Netlify. The API runs anywhere that keeps a Docker
container running, with PostgreSQL and Redis. It can't run on Netlify: it
holds WebSocket connections open and works through a job queue.

Set up the API first, because its address is compiled into the web app. To show
Relatrix without an API, see [Only the demo](#only-the-demo).

## 1. The API

1. Create a PostgreSQL database and a Redis instance.
2. Build the image: `docker build -f infra/docker/api.Dockerfile -t relatrix-api .`
3. Set its environment. [`apps/api/.env.example`](../../apps/api/.env.example)
   explains each variable. In production these need real values:

   | Variable | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DATABASE_URL`, `REDIS_URL` | The two services from step 1 |
   | `JWT_SECRET`, `ENCRYPTION_KEY` | New ones, from `pnpm secrets:gen`. Keep `ENCRYPTION_KEY`: saved connection passwords can't be read without it |
   | `CORS_ORIGINS` | The web app's address, such as `https://relatrix.example.com` |
   | `WEB_APP_URL` | The same address; links in emails use it |
   | `SMTP_URL`, `EMAIL_FROM` | Optional: a mail server for everyone. Users can connect their own under Integrations; without either, a forgotten password can't be reset. **Set it where strangers can sign up**: only then must new users confirm their address before they connect or share anything |
   | `S3_BUCKET`, or `FILES_DIR` | Where generated files go; the API doesn't start without one of them. See below |
   | `GENERATION_MEMORY_MB` | Optional: the most memory one generation may use, 2048 by default. The largest job needs about 800 MB. Give the container more than this |
   | `SANDBOX_DATABASE_URL` | Optional: a second PostgreSQL server (15 or later), as superuser, for the Lab. Users' SQL runs on it, so keep nothing else there and give it no way into your network. Without it, only live data works in the Lab |
   | `SENTRY_DSN` | Optional: see [Error tracking](#3-error-tracking) |

   Generated files go to one of these:

   - **A bucket**: set `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and
     `S3_SECRET_ACCESS_KEY`. Services other than AWS also need `S3_ENDPOINT`.
     Keep the bucket private. Needed when several API containers run.
   - **A folder**: set `FILES_DIR=/data/files` and keep it on a volume
     (`-v relatrix-files:/data/files`), or the files are gone with the
     container. The API runs as the user `node`, who must be able to write there.

4. Apply the migrations, now and before each new version:
   `docker run --rm --env-file <env file> relatrix-api node dist/database/migrate`
5. Back up the database every day, and keep `ENCRYPTION_KEY` somewhere else than the
   backup. Try once to restore it.
6. Start it behind HTTPS, with WebSocket upgrades allowed. Check that
   `https://<api address>/api/health` answers.

## 2. The web app on Netlify

1. Import the repository in Netlify. Set the **package directory** to
   `apps/web` and leave the **base directory** empty, so that pnpm installs
   the whole workspace. [`apps/web/netlify.toml`](../../apps/web/netlify.toml)
   holds the other settings.
2. Add the environment variables:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | `https://<api address>/api` |
   | `NEXT_PUBLIC_WS_URL` | `https://<api address>`, without `/api` |
   | `NEXT_PUBLIC_SITE_URL` | Optional. The public address, for canonical links, the sitemap and social cards. Without it, Netlify's `URL` is used |

   | `NEXT_PUBLIC_OPERATOR_NAME`, `NEXT_PUBLIC_CONTACT_EMAIL` | Who runs the site, and where people can ask about their data. Both are shown on the public `/privacy` page. Without them it says "whoever runs this copy" and points to the issues on GitHub |

   Read `/privacy` before others sign up. It describes what the software does, and
   you answer for it: add your hosting and mail companies if your law asks for
   their names, and have someone check it who knows that law.

   The build stops with a message if either of the first two is missing.
3. Deploy, then sign up, generate some data and watch its progress move. That
   covers the API, CORS and the WebSocket. The browser's console should show no
   `Content Security Policy` errors: pages may only talk to the addresses above.

These values are compiled into the pages: after changing one, deploy again.

Deploy previews have their own addresses. The API refuses their requests
unless `CORS_ORIGINS` lists them, so on a preview only the public pages work.

### Only the demo

The web app alone can run on sample data, in each visitor's browser. It needs no
API, database or Redis.

1. Import the repository as above, with `apps/web` as the package directory.
2. Add one environment variable: `NEXT_PUBLIC_ENABLE_MOCKS` = `true`.
3. Deploy. The sign-in page has a "Try the demo" button.

Generated rows, files and exported code are real, from the same engine as the
API's. Databases, AI, the Lab and coding assistants are simulated, and a bar at
the top says so. What a visitor changes is kept in their browser only.

To run both, make a second Netlify site from the same repository. Remove the
variable and deploy again to turn a demo into the real app.

## 3. Error tracking

Optional. Users can connect a Sentry project of their own under Integrations, and
need nothing from you for it. This is for faults of the server and the web app
themselves. Without a DSN nothing is sent.

1. In Sentry, create one project for the API (NestJS) and one for the web app
   (Next.js).
2. Set the API's DSN as `SENTRY_DSN`, and the web app's as
   `NEXT_PUBLIC_SENTRY_DSN` in Netlify.
3. For readable stack traces, also set `SENTRY_ORG`, `SENTRY_PROJECT` and
   `SENTRY_AUTH_TOKEN` in Netlify. Mark the token as a secret.

What is sent, and what never is, is in the
[security model](../security/security-model.md#error-tracking).
