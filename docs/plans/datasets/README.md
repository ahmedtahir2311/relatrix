# Datasets: future updates

Nine ideas that would make Relatrix useful to data scientists, AI teams and
people who work with data warehouses. Proposed January 2027.

Nothing here is designed or built. Each file says what a feature could do and
what makes it hard, so that whoever designs it starts ahead. Every "how it could
work" is a suggestion. Update the status here when something starts or ships.

Status: `idea` (not designed yet) · `designing` · `building` · `done`

## The idea behind all nine

**Huge, connected data where the right answers are known.**

Tools that learn from real data need that data first, and can only imitate it.
Nobody can say what the "true" churn rate behind a real dataset is. Relatrix
makes data from what the user says is true, so it can hand over the answers too.
It does this today for a few facts ([U4](../roadmap.md#u4-test-data-with-an-answer-key)).
These features take it to more kinds of truth, and to far more rows.

## Who it is for

| Who                           | What they need                                                    | Features that matter most |
| ----------------------------- | ----------------------------------------------------------------- | ------------------------- |
| Analytics and warehouse teams | Large, believable tables to test pipelines, dashboards and costs  | U26, U27, U28, U29        |
| Data scientists               | Data with patterns to find, and a way to check what a model found | U28, U30, U31, U33        |
| AI teams                      | Databases with questions and verified answers                     | U32, U28                  |
| Teachers and course makers    | A dataset for a class, with the answers for the teacher           | U28, U30, U31, U34        |

## Features

Size compares them with each other: S, M, L or XL.

| #   | Feature                                             | What it gives users                                                 | Needs | Size | Status |
| --- | --------------------------------------------------- | ------------------------------------------------------------------- | ----- | ---- | ------ |
| U26 | [Billion-row generation](billion-row-generation.md) | Data made in independent pieces, in parallel, with its links intact |       | XL   | `idea` |
| U27 | [Warehouse output](warehouse-output.md)             | Parquet files, and loading into DuckDB, Snowflake and BigQuery      |       | L    | `idea` |
| U28 | [Cause and effect](cause-and-effect.md)             | Columns that depend on each other, seasons and chosen distributions |       | L    | `idea` |
| U29 | [Star schemas](star-schemas.md)                     | Fact and dimension tables, history, and daily loads                 | U27   | L    | `idea` |
| U30 | [Machine learning sets](machine-learning-sets.md)   | Labels with known causes, and training and test sets                | U28   | M    | `idea` |
| U31 | [Messy data with a clean twin](messy-data.md)       | Realistic errors, and a list of every one                           |       | M    | `idea` |
| U32 | [Question sets for AI](question-sets.md)            | Questions, SQL and checked answers                                  |       | M    | `idea` |
| U33 | [Python package](python-package.md)                 | A dataset in a notebook with one line                               | U27   | M    | `idea` |
| U34 | [Dataset report](dataset-report.md)                 | What is in a dataset, and how it was made                           |       | S    | `idea` |

"Needs" lists what has to come first. Other links between them are in each file.

## What stands in the way today

- **Size.** A table can have 100,000 rows and a job 500,000, because all rows are
  in memory together (`packages/contracts/src/generation.ts`,
  [decision 0013](../../decisions/0013-large-generations.md)).
- **Patterns.** Dates follow each other, totals add up and a few parents have most
  of the children. Most other columns are random on their own: age has no effect on
  spending, so a model has little to learn.
- **Formats.** Exports are SQL, CSV and JSON. Rows can go straight into PostgreSQL
  and MySQL, and nowhere else.
- **Kinds of facts.** There are six (`packages/contracts/src/facts.ts`), at most
  ten in a job.

## Order of work

Not decided: it depends on who the first version should win over.

| First audience                            | Order              | Why                                                                        |
| ----------------------------------------- | ------------------ | -------------------------------------------------------------------------- |
| Analytics and warehouse teams (suggested) | U27, U28, U26, U29 | The most work, but the other features can build on it                      |
| Data scientists                           | U28, U30, U31, U33 | Useful at today's sizes; realistic patterns are hard to get right          |
| AI teams                                  | U32, then U28      | The quickest start, because it extends the answer key; a narrower audience |

Two things hold whichever comes first:

- U28 helps every audience. Without it, more rows are only more noise.
- Settle how U26 makes its pieces before U28 is built, even if U26 is built later.
  A rule that has to see all rows at once can't be used at that size.

## Rules for all of them

- **The same recipe gives the same rows.** That also has to hold whatever the
  number of pieces, threads or computers.
- **Existing recipes keep giving the rows they give now.** A new way of generating
  is a new setting or a new version of the recipe format.
- **The rules live in `packages/engine`**, which opens no connections and reads no
  environment. Writing files and loading warehouses belong outside it.
- **Say what is made up.** Every dataset carries a note that it is synthetic. It is
  not evidence about the real world, and a model trained on it has to be tested on
  real data.
- **No real rows.** None of these features reads a user's data.
  [U21 and U25](../roadmap.md#next-ten) are the ones that do, with rules of their own.

## Left out for now

- Images, audio and long documents. Relatrix makes tables.
- Learning a generator from real data with a neural network.
- Hosting public datasets, or a market for them.
