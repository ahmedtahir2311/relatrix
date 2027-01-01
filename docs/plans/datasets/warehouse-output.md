# U27. Warehouse output

Status: `idea` · Size: L · Part of [Datasets](README.md)

## What it gives users

Files and tables in the form that analytics tools expect. Parquet comes first:
pandas, Spark, DuckDB and the large warehouses all read it, so one format serves
nearly everyone.

## Today

Exports are SQL, CSV (one file a table, in a ZIP) and JSON. They go to a folder or
an S3 bucket (`apps/api/src/integrations/files`). Direct loading works for
PostgreSQL and MySQL. CSV has no types, so every user repairs dates and numbers
after loading.

## What it could do

**Files**

- [ ] Parquet with real types: decimals, dates, timestamps, booleans
- [ ] Several files a table, each of a size that suits parallel reading
- [ ] Folders by date, such as `orders/order_month=2026-03/part-0001.parquet`
- [ ] A single DuckDB file with all tables, to open and query at once
- [ ] A manifest with each file's table, rows and checksum

**Loading**

- [ ] The `CREATE TABLE` and load statements for DuckDB, Snowflake, BigQuery,
      Redshift and Databricks, for the user to run
- [ ] Later: load into them directly, from the command
- [ ] Iceberg or Delta tables, if users ask for them

**From the command**

```bash
relatrix export shop.recipe.json --format parquet --partition orders:placed_at:month --out ./shop
relatrix export shop.recipe.json --format parquet --out s3://my-bucket/shop
```

`export` is a new command; the names are only an example.

## How it could work

- The engine hands over rows and column types. A writer outside it makes the files,
  because the engine opens no connections and should stay small.
- Write in batches, so that a table is never in memory as a whole.
- Start with files and the SQL to load them. That gives most of the value, and we
  never hold a user's warehouse password.
- Add a warehouse's SQL beside the PostgreSQL and MySQL builders in
  `packages/engine/src/sql`. Don't add it to `DB_DIALECTS`: that list also means
  "can be connected to, compared and updated".

## Hard parts

- **Types differ.** A UUID is a type in one warehouse and text in another.
  Timestamps with and without a time zone are easy to get wrong. Each warehouse
  needs a written table of what becomes what.
- **Keys are often not enforced.** Many warehouses accept a primary or foreign key
  and don't check it. Our own check has to prove the links, not the load.
- **Testing.** DuckDB runs in CI. Snowflake and BigQuery need paid accounts, so
  decide how often they are tested and say so in the docs.
- **The library.** Compare Parquet writers on types, speed, size and license before
  choosing. Using DuckDB itself to write the files is one option.
- **The size of the npm package.** It is a 1.2 MB download with only the database drivers
  as dependencies ([decision 0014](../../decisions/0014-npm-package.md)). A large or
  native Parquet library would change that, so it may have to be optional.
- **Credentials**, if direct loading comes. In the API they need the same
  protection as saved connections. In the command they stay with the user.

## Out of scope

- Importing, comparing or updating a warehouse's tables from the canvas.
- Streaming into Kafka and the like. [Live data](../roadmap.md#u8-a-database-that-is-alive)
  is the closer start for that.

## How we would know it works

- Each type survives a round trip: written by us, read by DuckDB and pandas, and
  equal to the original, also for empty values and the largest numbers.
- The answer key's SQL gives the right answers in DuckDB.
- The load statements were run on each warehouse we name.

## Questions to answer first

- Which warehouse do the first users have?
- Should Parquet be in the web app too, or in the command only?

## Related

Needed by [star schemas](star-schemas.md) and the
[Python package](python-package.md). Makes
[billion-row generation](billion-row-generation.md) usable.
