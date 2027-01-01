# Relatrix docs

How Relatrix is built and why. Start with the architecture overview; the
root [README](../README.md) covers setup, and
[CONTRIBUTING.md](../CONTRIBUTING.md) the commands and tests.

```
docs/
├── architecture/   how the system fits together
├── security/       what protects users' data, and the rules new code follows
├── guides/         step-by-step tasks
├── decisions/      architecture decision records (ADRs): one decision per file
└── plans/          roadmap.md is what's next, datasets/ is for later; backend-plan.md is historical
```

| Document | Read it when |
| --- | --- |
| [architecture/overview.md](architecture/overview.md) | You are new to the codebase |
| [security/security-model.md](security/security-model.md) | You add an endpoint, a query or anything that touches tokens or users' databases |
| [guides/adding-a-feature.md](guides/adding-a-feature.md) | You add an endpoint and the screen that uses it |
| [guides/database-changes.md](guides/database-changes.md) | You change a table, a column or an enum |
| [guides/column-rules.md](guides/column-rules.md) | You add a ready-made design, or linked rows have to agree with each other |
| [guides/using-the-package.md](guides/using-the-package.md) | You fill a database from a recipe in your own project, with the `relatrix` package |
| [guides/seeding-in-ci.md](guides/seeding-in-ci.md) | You fill a database from a recipe in tests or CI, or publish the action and the command |
| [guides/deploying.md](guides/deploying.md) | You put Relatrix online, or change an environment variable there |
| [decisions/](decisions/README.md) | You want to know why something is the way it is, or you are about to change it |
| [plans/roadmap.md](plans/roadmap.md) | You want to know what is next, or you pick up one of the ideas |
| [plans/datasets/](plans/datasets/README.md) | You want the ideas for data scientists, AI teams and data warehouses |
| [plans/backend-plan.md](plans/backend-plan.md) | Historical: the plan the API was first built from |

Other docs live next to what they describe: [AGENTS.md](../AGENTS.md) (folder
layout and import rules), [infra/README.md](../infra/README.md) (local
services) and [design/README.md](../design/README.md) (brand assets).

## Writing docs here

- One topic per file, in the folder that matches its kind. Use lowercase
  file names with hyphens.
- Link to code by path (`apps/api/src/...`) instead of copying it; copies go
  stale.
- When a document stops being true, update it in the same change. Mark plans
  as historical when they are done.
