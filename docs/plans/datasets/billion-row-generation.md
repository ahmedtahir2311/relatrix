# U26. Billion-row generation

Status: `idea` · Size: XL · Part of [Datasets](README.md)

## What it gives users

A database as large as a real one: a billion order lines with their orders,
customers and products, where every link leads somewhere. The user asks for a size
("about 200 GB" or "a billion order lines"), and sees the time and disk it will
take before starting.

Who needs it: people who test what a warehouse query costs, how a pipeline behaves
at full size, or which partitioning works.

## Today

- A job builds every row in memory, then writes them. That caps it at 500,000 rows
  ([decision 0013](../../decisions/0013-large-generations.md)).
- The Lab reaches 1,000,000 rows a table by copying rows inside PostgreSQL
  (`packages/engine/src/multiply.ts`). That is right for timing queries, but each
  copy repeats the same names and amounts, so it is no good for analysis.

## What it could do

- [ ] Choose a target by rows, by file size or by a scale factor
- [ ] Use every processor core, and later several computers
- [ ] Use the same amount of memory whatever the number of rows
- [ ] Show progress, stop, and go on later without starting over
- [ ] Make one piece again by itself, for example after a failed upload
- [ ] Make a 1% sample that is a true part of the whole, with its links intact
- [ ] Keep facts exact: "revenue grows 8% a month" holds for all pieces together

## How it could work

Cut the work into pieces that don't need each other.

1. **Plan.** From the row counts, decide how many rows each piece gets and which
   range of keys it uses. The plan is small and depends only on the recipe.
2. **Shared tables first.** Small tables that everything refers to, such as
   products and countries, are made once and given to every piece.
3. **Families.** One piece makes a range of customers with everything that belongs
   to them: orders, lines, payments. Dates and totals agree inside a family, so
   today's rules can work there almost unchanged.
4. **A seed per piece**, worked out from the recipe's seed and the piece's number.
   Any piece can then be made alone, in any order, on any computer.

```
plan ─▶ shared tables ─┬▶ piece 1: customers 1 to 50,000 and all that is theirs
                       ├▶ piece 2: customers 50,001 to 100,000
                       └▶ …
```

Run it from the `relatrix` command first. A job of hours doesn't fit beside the
API's other work, and the user's own computer or cloud pays for it.

## Hard parts

- **Tables with two large parents.** On a marketplace an order belongs to a buyer
  and a seller, who may be in different pieces. The seller's key can be worked out
  from the plan, but their sign-up date also has to be known without making them.
  Values that other pieces need must come from the key alone.
- **Exact facts.** The plan has to divide each month's target between the pieces
  and share out the last cents. The best seller is a plan-level decision too.
- **Totals across families**, such as units sold per product. They need a second
  pass, or are left out at this size.
- **Unique values.** A list of used values doesn't fit in memory. Unique text has to
  contain its row number, or come from a shuffle that can't repeat.
- **Order of keys.** Today keys are numbered in the order things happened. Across
  pieces that only holds within each one, unless pieces are also cut by time.
- **Number types.** `INTEGER` and `SERIAL` end at 2,147,483,647. The plan should
  refuse a count that doesn't fit, and suggest `BIGINT`.
- **Speed.** Faker may be too slow. Measure rows a second per core before designing;
  values may have to be drawn from prepared lists.

## Out of scope

- A hosted service that runs huge jobs for users.
- The same rows as the in-memory generator for the same seed. This is a second way
  to generate, and the recipe says which one it uses.

## How we would know it works

- Memory stays flat between 1 million and 100 million rows.
- One piece and sixteen pieces give the same rows.
- SQL finds no row without its parent, and every answer in the key is right.
- A run that was stopped and continued equals one that was not.

## Questions to answer first

- What size do the first users need? 100 million rows is far easier than 10 billion.
- Is TypeScript with worker threads fast enough, or does the inner loop need
  something else?
- Should small jobs move to this way too, so that there is only one to maintain?

## Related

[Warehouse output](warehouse-output.md): at this size SQL and CSV are no longer
practical. [Cause and effect](cause-and-effect.md): its rules have to work within a
piece.
