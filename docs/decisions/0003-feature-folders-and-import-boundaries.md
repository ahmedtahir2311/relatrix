# 0003. Group code by feature and enforce import boundaries

- Status: Accepted
- Date: 2026-12-21

## Context

The web app was grouped by file type (`components/`, `hooks/`, `api/`,
`types/`), so one feature was spread over many folders and anything could
import anything. The API had modules but no rule about reaching into another
module's files, and shared folders imported from modules.

## Decision

Both apps group code by feature, named alike: `apps/api/src/modules/<name>`
and `apps/web/src/features/<name>` (`auth`, `schemas`, `connections`,
`generation`, `migration`). Each feature exposes a public API in `index.ts`.

`import/no-restricted-paths` enforces the rules in `pnpm lint`:

- Code outside a feature imports only its `index.ts`.
- Shared folders (`common/`, `config/`, `database/`, `redis/`,
  `integrations/` in the API; `components/ui`, `hooks/`, `lib/`, `stores/` in
  the web app) never import from features.
- Code used by one feature stays in it. It moves to a shared folder when a
  second feature needs it.

## Consequences

- A feature can be read, changed or deleted in one place.
- Dependencies between features are visible in their `index.ts` files.
- Sharing something means exporting it on purpose.
- Some generic-looking code lives inside one feature until it is needed
  elsewhere.
