# infra

Everything needed to run Relatrix's supporting services. Run the commands
from the repository root.

```
infra/
├── compose/
│   └── dev.yml          PostgreSQL 17 and Redis 7 for local development, MySQL 9 for tests
├── docker/
│   ├── api.Dockerfile   production image of the API
│   └── web.Dockerfile   production image of the web app
└── scripts/
    └── gen-secrets.sh   prints a JWT_SECRET and ENCRYPTION_KEY for apps/api/.env
```

## compose/

| Command | What it does |
| --- | --- |
| `pnpm services:up` | Start Postgres and Redis, and wait until both are healthy |
| `pnpm services:mysql` | Start MySQL for the MySQL integration tests. It keeps no data |
| `pnpm services:down` | Stop them. Data is kept in the `relatrix_postgres-data` and `relatrix_redis-data` volumes |
| `pnpm services:logs` | Follow both services' logs |

Both ports are bound to `127.0.0.1`, so the dev databases can't be reached
from other machines on the network. Defaults match `apps/api/.env.example`.

To change a port or credential, put the variable in a `.env` file at the
repository root (gitignored): `POSTGRES_USER`, `POSTGRES_PASSWORD`,
`POSTGRES_DB`, `POSTGRES_PORT`, `REDIS_PORT`. For example, if something else
already uses 6379:

```bash
echo "REDIS_PORT=6381" >> .env
# and in apps/api/.env: REDIS_URL=redis://localhost:6381
```

To start again with empty databases:

```bash
docker compose -f infra/compose/dev.yml down -v   # -v deletes the volumes
pnpm services:up && pnpm db:migrate
```

## docker/

The web app is set up for Netlify
([docs/guides/deploying.md](../docs/guides/deploying.md)); its image is for
hosting it elsewhere. Build either from the repository root:

```bash
docker build -f infra/docker/api.Dockerfile -t relatrix-api .
docker build -f infra/docker/web.Dockerfile -t relatrix-web \
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api \
  --build-arg NEXT_PUBLIC_WS_URL=https://api.example.com .
```

The API reads its settings from the environment (`apps/api/.env.example`
lists them). Apply migrations before starting a new version:

```bash
docker run --rm --env-file <env file> relatrix-api node dist/database/migrate
```

The web app's API address is compiled in, so each environment needs its own
web image. CI builds both images on every pull request but pushes them
nowhere.

## scripts/

`pnpm secrets:gen` prints new values for `JWT_SECRET` and `ENCRYPTION_KEY`.
It writes nothing; paste the output into `apps/api/.env`. Use different values
in every environment, and keep `ENCRYPTION_KEY` once it is set: saved
connection passwords are encrypted with it and can't be read after it changes.

## Adding to infra

- Compose files for other setups (a full stack, CI) go in `compose/`, named
  for what they run.
- Shell scripts go in `scripts/` and get a `pnpm` entry in the root
  `package.json`.
- Never commit real credentials. Defaults in compose files are for local use
  only.
