# Decisions

Architecture decision records (ADRs): one file per decision that shapes the
codebase, with the reasons and what was given up. When a decision changes,
write a new record that supersedes the old one, and mark the old one
**Superseded by NNNN**. Don't rewrite history.

| # | Decision | Status |
| --- | --- | --- |
| [0001](0001-monorepo.md) | One pnpm + Turborepo monorepo for web, API and shared packages | Accepted |
| [0002](0002-shared-contracts-package.md) | API contracts live in `@relatrix/contracts`, written in Zod | Accepted |
| [0003](0003-feature-folders-and-import-boundaries.md) | Code grouped by feature, with import boundaries enforced by lint | Accepted |
| [0004](0004-nestjs-11-commonjs.md) | Stay on NestJS 11 (CommonJS) for now | Accepted |
| [0005](0005-token-versioning.md) | End sessions with a per-user token version | Accepted |
| [0006](0006-updating-databases.md) | Update databases by comparing, and remember what was applied | Accepted |
| [0007](0007-engine-package.md) | The generator and the SQL builders are a package | Accepted |
| [0008](0008-sandbox-databases.md) | Throwaway databases on a PostgreSQL server of their own | Accepted |
| [0009](0009-user-integrations.md) | Integrations that users connect themselves | Accepted |
| [0010](0010-ai-assistant.md) | AI that drafts and suggests, on the user's own key | Accepted |
| [0011](0011-coding-assistants.md) | Coding assistants work through access keys and proposals | Accepted |
| [0012](0012-models-as-text.md) | Models are written and read as text | Accepted |
| [0013](0013-large-generations.md) | Large generations run in a thread and end up in files | Accepted |
| [0014](0014-npm-package.md) | One npm package, with the generator inside it | Accepted |

## Template

Copy this into `NNNN-short-title.md`, numbering from the last record.

```md
# NNNN. Title

- Status: Proposed | Accepted | Superseded by NNNN
- Date: YYYY-MM-DD

## Context
What forces the decision: the problem, constraints, what was true then.

## Decision
What we do, in one or two paragraphs.

## Consequences
What gets easier, what gets harder, and what we gave up.
```
