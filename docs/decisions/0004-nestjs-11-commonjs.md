# 0004. Stay on NestJS 11 (CommonJS) for now

- Status: Accepted
- Date: 2026-12-21

## Context

When the API's versions were aligned, NestJS 12 was available. It ships as
ES modules only. The API and `@relatrix/contracts` compile to CommonJS, and
several dependencies, Jest included, need extra setup to run under ESM.

## Decision

Use NestJS 11 with Express 5, and keep the API and the contracts package on
CommonJS. Revisit when moving the API to ESM is worth it on its own, or when
NestJS 11 stops getting security fixes.

## Consequences

- No module-system migration during the restructure.
- The upgrade to NestJS 12 will include the ESM move: package `type`,
  `tsconfig` module settings, Jest (or a move to Vitest), and the contracts
  package output.
