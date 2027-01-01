# U31. Messy data with a clean twin

Status: `idea` · Size: M · Part of [Datasets](README.md)

## What it gives users

Two versions of the same dataset: one as it should be, and one as it would arrive from
five different systems. A third file lists every error that was put in.

People who clean data, match records or write quality checks can then measure their
work: "you found 940 of the 1,000 duplicates, and called 12 good rows duplicates".
With real data nobody knows the full list of errors.

## Today

"Difficult" data ([U7](../roadmap.md#u7-data-that-tries-to-break-your-app)) mixes in
extreme values that a program must be able to handle, such as emoji and leap days.
Those values are valid. Messy data is different: the values are wrong, and wrong in the
ways people and systems get things wrong. Its list of changed rows is a good start for
the list of errors.

## What it could do

**Kinds of errors**

- [ ] Missing values: at random, or more often for some groups than for others
- [ ] The same person twice, with a nickname, a typo or an old address
- [ ] Spelling: `Jon` and `John`, swapped letters, lost accents
- [ ] One thing written in many ways: `USA`, `U.S.`, `United States`
- [ ] Mixed formats: `03/04/2026`, `2026-04-03`, prices with a comma
- [ ] Wrong units: grams among kilograms, cents among euros
- [ ] Values in the wrong column, and spaces or line breaks in text
- [ ] Stand-ins for "unknown": `N/A`, `-1`, `1900-01-01`
- [ ] Links to rows that don't exist, and totals that don't add up
- [ ] Encoding damage, such as `MÃ¼ller`

**Control**

- [ ] A level, from "a careful company" to "ten years of spreadsheets"
- [ ] Or a share for each kind, and for each column
- [ ] Errors that start on a day or come from one source, as real ones do

**Checking**

- [ ] The clean twin, and the list: table, row, column, kind, before, after
- [ ] Score a cleaned file against the clean twin

## Example

| table     | row   | column  | kind              | before  | after       |
| --------- | ----- | ------- | ----------------- | ------- | ----------- |
| customers | 1042  | country | many spellings    | Germany | Deutschland |
| customers | 88017 |         | duplicate of 1042 |         |             |
| orders    | 5531  | total   | wrong unit        | 49.90   | 4990        |

## How it could work

A step after generation: take clean rows, apply errors, write down each one. It changes
nothing in the generator. It has a seed of its own, so the same clean data can be made
messy in several ways.

## Hard parts

- **The database refuses many errors.** `N/A` doesn't fit a date column, and a broken
  link breaks a foreign key. Messy data needs files, or tables with loose types and no
  keys. Show the user which.
- **Errors on top of errors.** When a duplicate also gets a typo, the list has to lead
  back to the original.
- **Believable duplicates.** Random letters are easy to spot. Nicknames and habits
  differ by language, so start with English and say so.
- **Facts.** The answer key is for the clean twin. Say so in the report, and don't mix
  the two.

## Out of scope

- Cleaning users' real data.
- Breaking files on purpose to attack a program. Security testing is another job.

## How we would know it works

- Undoing the list on the messy version gives the clean twin, value for value.
- The share of each kind is the one that was asked for.
- No change is missing from the list.

## Questions to answer first

- Is scoring a cleaned file part of the first version? It is what makes this different.
- Is this one setting with "Difficult", or beside it?

## Related

[Star schemas](star-schemas.md) use late and duplicate rows.
[Machine learning sets](machine-learning-sets.md) can use missing values.
