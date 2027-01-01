# U32. Question sets for AI

Status: `idea` · Size: M · Part of [Datasets](README.md)

## What it gives users

A database, with questions about it in plain language, the SQL that answers each one,
and the answer itself. AI teams use such sets to test assistants that answer questions
about data, and to train models that write SQL.

Companies can go a step further: make a set for their own design, and find out how well
an assistant does on it without giving it a real row.

Research shows the interest. [OmniSQL](https://arxiv.org/html/2503.02240) built about
2.5 million examples on more than 16,000 synthetic databases.

## Today

The answer key has most of the parts: a question, SQL, and the expected rows
(`Answer` in `packages/contracts/src/facts.ts`). `relatrix check` runs the SQL and
compares. But there are at most ten, one for each fact the user stated, and all are of
six kinds.

## What it could do

**Questions**

- [ ] Made from the design: counts, totals, top ten, by month, compared with last year
- [ ] Levels: one table, several tables, subqueries, window functions
- [ ] Several ways of asking the same thing
- [ ] Questions that can't be answered from the data, where the right reply is to say so
- [ ] Unclear questions, with what should be asked back
- [ ] Longer tasks for agents: "find out why revenue fell in March", with the planted
      cause as the answer

**Checking**

- [ ] Every query is run, and its answer stored
- [ ] Queries that return nothing, or the same as another question, are dropped
- [ ] The same questions on a second database with other rows, to catch SQL that was
      right by luck

**Output**

- [ ] JSON Lines: question, SQL, answer, level, tables used
- [ ] Training and test parts that don't share designs
- [ ] `relatrix grade`: run an assistant's SQL and score the answers

## Example

```json
{
  "id": "shop-0417",
  "question": "Which product category earned the most in March 2026?",
  "sql": "SELECT c.name, SUM(i.total) FROM ...",
  "answer": [["Garden", "48210.50"]],
  "level": "several tables",
  "tables": ["categories", "products", "order_items", "orders"]
}
```

## How it could work

1. Patterns in the engine make SQL from the design. SQL from patterns always fits the
   tables, needs no AI and is the same each time.
2. Plain wording comes from the pattern too. With the user's own AI key
   ([decision 0010](../../decisions/0010-ai-assistant.md)), a model can then rephrase it.
3. The SQL runs in a throwaway database
   ([decision 0008](../../decisions/0008-sandbox-databases.md)), which gives the answer.

The SQL comes first and the question second. The other way round, nobody can be sure
that the SQL is right.

## Hard parts

- **Questions people would ask.** Patterns easily give "the average of the postcode".
  Columns need a role: amount, date, category, name or key.
- **Rewording can change the meaning.** Needs a second check, and a sample read by a
  person before a set is published.
- **Comparing answers.** Order, rounding and column names may differ in a right answer.
  Write down the rules before scoring anyone.
- **Ties.** "The best customer" has two answers when two are equal. Drop such questions,
  or accept both.
- **Running SQL that a model wrote** in `grade`. Only in the sandbox, with its time
  limit.
- **AI services have terms** about using their output to train other models. Users have to
  check theirs, and the output should record which model reworded what.

## Out of scope

- Training a model, or offering our own assistant for SQL.
- A public ranking of models.

## How we would know it works

- Every query runs, and gives its stored answer again on a fresh database.
- In a sample of 200, people find the question clear and the SQL right for it in at least
  95%. The number is a proposal.
- Assistants of different strength get clearly different scores.

## Questions to answer first

- Testing or training first? Testing needs hundreds of good questions, training many
  thousands. Testing is the better start.
- Which SQL dialects?

## Related

[Cause and effect](cause-and-effect.md) makes "why" questions possible. The MCP server
([U11](../roadmap.md#u11-relatrix-for-ai-assistants)) could offer a set to an agent.
