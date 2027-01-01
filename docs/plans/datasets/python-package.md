# U33. Python package

Status: `idea` · Size: M · Part of [Datasets](README.md)

## What it gives users

A dataset in a notebook with one line, in the language data people use:

```python
import relatrix

shop = relatrix.load("shop.recipe.json")
shop["orders"].head()                  # a pandas DataFrame
shop.sql("SELECT count(*) FROM orders")
shop.answers                           # the answer key
```

The names are only an example.

## Today

There is a command and a `seed()` function for Node, and neither is published on npm yet
([U13](../roadmap.md#u13-test-helpers)). Python users have to export CSV files from the
web app and repair the types themselves.

## What it could do

- [ ] Load a recipe as pandas or Polars tables, or as a DuckDB connection
- [ ] Change the size, the seed and the effects from Python
- [ ] Ready-made datasets by name: `relatrix.load("shop", rows=100_000)`
- [ ] Keep what was made in a cache, and make it again only when the recipe changes
- [ ] Check links, and compare results with the answer key
- [ ] Describe tables in Python, without the web app
- [ ] Notebooks that run on Google Colab, as examples
- [ ] A pytest fixture, as `seed()` is for Vitest

## How it could work

The generator is TypeScript. There are three ways to reach it from Python:

| Way                                                    | For                                                         | Against                                                                         |
| ------------------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Call the `relatrix` command and read its Parquet files | One generator, so the same rows everywhere. Little new code | The program has to come with the package, or Node has to be installed           |
| Call the Relatrix API                                  | Nothing to install                                          | Needs an account, a server and a connection                                     |
| Write the generator again in Python                    | Feels native                                                | Two generators that will drift apart. The same recipe would give different rows |

Suggested: the first, with the command packed as a single program for each system. The
third breaks the promise that a recipe gives the same rows everywhere.

## Hard parts

- **Packing.** A program for Linux, macOS and Windows, for Intel and ARM, with its size
  kept reasonable. Measure the size early.
- **Types.** Whole numbers with empty values, decimals and time zones are where pandas
  surprises people. Parquet solves most of it.
- **Large data.** Above memory size, give a DuckDB connection instead of a DataFrame.
- **Two packages to release** with matching versions. Automate it from the start.
- **Versions decide the rows.** The generator and Faker are bundled into the `relatrix`
  npm package for that reason ([decision 0014](../../decisions/0014-npm-package.md)).
  The Python package has to carry, and name, one exact version of it.
- **The name.** Check that it is free on PyPI before announcing it.

## Out of scope

- Statistics or plotting. Other packages do that well.
- An R package. Parquet files already work there.

## How we would know it works

- The same recipe gives equal rows from Python and from the command.
- From `pip install` to a first table takes under a minute, without Node.
- The example notebooks run in CI.

## Questions to answer first

- Is the command published on npm first? This depends on the same release work.
- pandas, Polars or both in the first version?

## Related

Needs Parquet from [warehouse output](warehouse-output.md). It is how most people would
meet [machine learning sets](machine-learning-sets.md).
