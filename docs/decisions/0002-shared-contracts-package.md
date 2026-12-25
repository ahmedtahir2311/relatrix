# 0002. API contracts live in @relatrix/contracts

- Status: Accepted
- Date: 2026-12-21

## Context

The API validated bodies with one set of rules and the web forms with
another, and response types were written by hand on both sides. Drift was
found only at run time. Responses were raw database rows, so a new column
(or a password hash) could reach the client by accident.

## Decision

`packages/contracts` holds what the two apps agree on: request schemas in
Zod (`xxxSchema`, with `XxxRequest` = `z.input` and `XxxDto` = `z.output`),
response interfaces, the response envelope, the WebSocket events, and the
value lists behind database enums. It is built with `tsc` to CommonJS.

The API validates every body with these schemas (`ZodValidationPipe`).
Every controller method returns a contract type, built field by field by a
presenter. The web types its API calls and validates its forms with the same
schemas.

## Consequences

- Changing an endpoint starts in the contracts package; both apps then fail
  to compile until they agree.
- Forms and the API show the same validation messages.
- Only listed fields leave the server.
- Apps use the built `dist/`, so the package must be built before an app's
  scripts run (Turborepo does this; `pnpm dev` rebuilds on change).
- Zod is shared, so both apps move to new Zod versions together.
