# U29. Star schemas

Status: `idea` · Size: L · Part of [Datasets](README.md)

## What it gives users

The tables an analyst works with, beside the tables an app works with. Relatrix
turns a normal design into facts and dimensions, fills both with the same story, and
delivers it day by day as a real pipeline would receive it.

That makes it possible to test a whole pipeline: raw tables go in, and the expected
result is there to compare with.

## Terms

- **Fact table**: one row for each thing that happened, such as a line that was sold.
- **Dimension**: what describes it, such as the customer, the product or the day.
- **Slowly changing dimension, type 2**: keeps history. A customer who moves gets a
  second row, and each row says from when until when it was true.

## Today

A design is a set of tables and links, with no notion of facts or dimensions. Rows
show their last state only: nothing says where a customer lived last year. All rows
arrive at once.

## What it could do

**Shape**

- [ ] Suggest a star from a design: which tables are facts, which are dimensions
- [ ] Add a calendar table, with fiscal years and holidays
- [ ] Ready-made stars: retail sales, subscriptions, stock in a warehouse, web visits

**History**

- [ ] Choose what changes over time, such as price, address or plan, and how often
- [ ] Type 2 rows with valid-from, valid-to and a current flag
- [ ] Facts that point to the version that was true that day

**Delivery**

- [ ] A first full load, then a file or folder for each day
- [ ] Change records: inserted, updated, deleted, as change data capture sends them
- [ ] Rows that arrive late, arrive twice, or arrive before their customer
- [ ] A column that appears halfway, to test schema changes

**Checking**

- [ ] The correct final tables, to compare a pipeline's result with
- [ ] `relatrix check` that lists which rows differ and why

## Example

```
raw/2026-03-01/orders.parquet       4,120 rows
raw/2026-03-02/orders.parquet       4,377 rows, 12 of them from 1 March
raw/2026-03-02/customers.parquet      211 changes, 9 moved house
expected/dim_customer.parquet      58,300 rows, with history
expected/fact_sales.parquet       912,044 rows
```

## How it could work

- Make the app's rows first, then derive the star from them. Both then agree by
  construction, and today's rules keep working.
- Build on the timelines of live data (`packages/engine/src/generate/timeline.ts`),
  which already describe how a record changes. Write them out by day.
- Derive the star in the engine as well as in SQL. The SQL is useful as an example
  for users, and comparing both is a test for us.

## Hard parts

- **Choosing the grain.** What one fact row stands for is a business decision. Relatrix
  can suggest it, but the user has to confirm it.
- **Keys.** Dimensions with history need a key of their own beside the customer's. The
  design needs a way to say so.
- **Keys over several columns** are common in fact tables. Designs can hold them as
  primary keys, but not yet as foreign keys: see
  [U16](../roadmap.md#u16-designs-that-hold-the-whole-schema).
- **Mess and truth together.** Late and duplicate rows belong in the raw files and
  never in the expected result.

## Out of scope

- Being a pipeline tool, or replacing dbt. Relatrix makes the input and the expected
  output. Files for dbt tests could be an export later.
- Data vault and other styles of modelling.

## How we would know it works

- A simple reference pipeline, run on the raw files in DuckDB, gives exactly the
  expected tables.
- For any day in the past, each customer has one valid row.
- Revenue in the star equals revenue in the app's tables, for each month.

## Questions to answer first

- Is the star drawn on the canvas as a design of its own, or only an export?
- Which matters more to the first users: the star itself, or the daily files?

## Related

Needs [warehouse output](warehouse-output.md). Shares its late and duplicate rows
with [messy data](messy-data.md).
