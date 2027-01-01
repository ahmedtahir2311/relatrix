# U34. Dataset report

Status: `idea` · Size: S · Part of [Datasets](README.md)

## What it gives users

A page that comes with every dataset and answers the questions anyone has who receives
one: what is in it, can I trust it, how was it made, and what may I use it for. It can go
with the files to a colleague, a class or a public dataset site.

## Today

A job has a report with the answer key, the difficult rows and the rows the database must
refuse (`GenerationReport` in `packages/contracts/src/facts.ts`). It says nothing about
the data as a whole. Users open the tables and look.

## What it could do

**What is in it**

- [ ] Tables, rows, sizes and a diagram
- [ ] For each column: type, share of empty values, number of different values, lowest and
      highest, the most common, and a small chart
- [ ] For each link: children per parent, and how uneven that is
- [ ] Rows over time

**Can I trust it**

- [ ] Every link checked, every key unique, every total added up
- [ ] Facts and [effects](cause-and-effect.md): asked for, and measured
- [ ] Warnings: a column with one value, or a row count that had to change

**How it was made**

- [ ] The recipe, the seed, the day and the version of Relatrix, so that anyone can make it
      again
- [ ] A clear note that it is synthetic, with the assumptions that were put in
- [ ] What it is for, and what it should not be used for

**Forms**

- [ ] In the web app, and as one HTML file that works offline
- [ ] Markdown, in the form of a dataset card for sites such as Hugging Face
- [ ] JSON, to compare two datasets or to fail a CI run

## Example

```
shop · 612,400 rows in 8 tables · synthetic
Links      7 of 7 complete
Totals     orders = sum of their lines, 120,000 of 120,000
Asked      revenue grows 8.0% a month     measured 8.0%
Asked      premium customers spend × 3    measured × 2.97
Made with  recipe 4f1c…, seed 42, for 2027-01-01
```

## How it could work

Count while the rows are written, so that nothing is read twice. Exact counts for small
tables. For large ones, use estimates that can be added up across
[pieces](billion-row-generation.md), and mark them as estimates.

The check has to be separate from the generator: if it trusts the same code, it repeats
the same mistake. Running SQL on the finished data, as the answer key does, is safer.

## Hard parts

- **Honest wording.** "Realistic" can't be measured without real data to compare with.
  Report what was asked for and what was measured, and give no single quality score.
- **Length.** Fifty tables with ten columns each need a summary first and details on
  demand.
- **Design names in shared files.** The recipe and the report show table and column names.
  Say so before the user publishes one.

## Out of scope

- Comparing with a real dataset. That belongs to
  [U21](../roadmap.md#u21-test-data-shaped-like-production).
- Checking data that Relatrix didn't make. See
  [U19](../roadmap.md#u19-database-check-up) for live databases.

## How we would know it works

- Every number equals the one that SQL gives on the same data, or is marked as an
  estimate with its margin.
- A dataset that was damaged on purpose, with a broken link or a wrong total, is reported
  as such.
- The HTML file opens without a connection and loads nothing from elsewhere.

## Questions to answer first

- Is it made for every job, or only when asked? It should cost only a small part of the
  job's time.
- Which license should a public dataset suggest? That is the user's choice, so offer a
  field and no default.

## Related

Small, and useful beside all the others. It is a good first piece if the larger features
have to wait.
