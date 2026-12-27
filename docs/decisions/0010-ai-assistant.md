# 0010. AI that drafts and suggests, on the user's own key

- Status: Accepted
- Date: 2026-12-27

## Context
U3 turns a sentence into a schema, and looks for what a schema is missing. An
AI answers in its own words, can be wrong, and can be talked into things by
text it reads. It also costs money on each call.

## Decision
The `assistant` module asks one question per request, on the key the user saved
(decision 0009). Claude is called through Anthropic's SDK, OpenAI over HTTP,
and both are held to a JSON shape from `@relatrix/contracts`.

Neither route saves anything. A draft becomes a schema only when the user
creates it, and a suggestion is added only when they say so.

What the AI writes never reaches SQL as it is. `designFromDraft` and
`applySuggestion` turn it into a design: names become plain identifiers, only
known types and fake data providers are kept, and defaults must be plain values.
An index is written from names already in the schema. The API uses the same
`applySuggestion` to drop what doesn't fit as the web app does to add it.

An AI service gets the description, or the names and types of tables and
columns. It gets no rows, default values, value lists or connections.

## Alternatives
- **Relatrix's own key.** Easier for users, but needs billing and limits first.
- **Letting the AI write SQL.** It would have to be parsed and checked anyway.
- **A background job.** Survives a closed page, but one answer takes a minute or
  two and can be asked for again.

## Consequences
- A request can take up to three minutes, so a proxy in front of the API must
  wait that long.
- The models are named in `ai-client.service.ts`, and need changing when a
  provider retires one.
- Claude Opus 5.6 needs an account that lets Anthropic keep data for 30 days.
- A design has no place for indexes, so those are SQL to copy.
