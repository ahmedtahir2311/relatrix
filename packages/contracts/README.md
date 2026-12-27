# @relatrix/contracts

What the Relatrix API and its web app agree on: request schemas (Zod), response
types, the response envelope, WebSocket events, recipes and ready-made designs.

Each request has a schema and two types: `XxxRequest` is what a client sends,
and `XxxDto` is what the API has after checking it. Dates in responses are ISO
strings, and empty fields are `null`.

Change an endpoint here first, then make both apps compile. They use the built
`dist/`; `pnpm dev` keeps it up to date. The rules are in
[AGENTS.md](../../AGENTS.md), "packages/contracts".
