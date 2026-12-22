# 0001. One monorepo for web, API and shared packages

- Status: Accepted
- Date: 2026-12-21

## Context

The web app and the API lived in two repositories (`relatrix` and
`relatrix-backend`). Each declared its own copy of the API's request and
response types. The copies drifted: field names differed (`sizeBytes` and
`fileSizeBytes`), and some requests the web sent were rejected by the API.
A change to an endpoint needed two pull requests that had to land together.

## Decision

One repository with pnpm workspaces and Turborepo: `apps/web`, `apps/api`,
`packages/*`. Both histories were imported, so `git log` still works for old
files. Tasks (`dev`, `build`, `lint`, `typecheck`, `test`) run from the root
and build shared packages first.

## Consequences

- An endpoint change and its UI land in one commit, and are type-checked
  together.
- Shared code has a home (`packages/`), which made [0002](0002-shared-contracts-package.md) possible.
- Dependencies are added to the app that uses them, not to the root.
- Both apps must agree on tool versions (TypeScript, Zod, Node).
- Deployment stays per app: the monorepo doesn't force one release cycle.
