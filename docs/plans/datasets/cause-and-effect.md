# U28. Cause and effect

Status: `idea` · Size: L · Part of [Datasets](README.md)

## What it gives users

Data with something to find in it. Users say how things influence each other, in
plain words, and the rows follow:

- Premium customers spend three times as much.
- Older customers return fewer orders.
- Sales double in December and drop on Sundays.
- Late deliveries lead to lower ratings.

An analyst can then discover the pattern, and compare it with what was put in.

## Today

`packages/engine/src/generate/realism.ts` makes dates follow each other, totals add
up and a few parents have most of the children. Facts set growth, a share or a best
seller. Everything else is random on its own. A group-by on country, age or plan
shows flat, equal bars, which is the first thing that gives made-up data away.

## What it could do

**One column**

- [ ] Choose how numbers are spread: even, bell-shaped, a long tail, or a few peaks
- [ ] Give values weights: 70% free, 25% pro, 5% enterprise
- [ ] Set a range and a typical value, and see a small chart while choosing

**Between columns**

- [ ] Same row: city fits country, postcode fits city, weight follows height
- [ ] Across a link: a customer's plan changes the size of their orders
- [ ] A chance that depends on something: 30% of late orders are returned, 5% of others
- [ ] How strong an effect is, from "barely visible" to "obvious"

**Over time**

- [ ] Busy hours, weekdays, seasons and holidays
- [ ] An event: a sale, an outage, a price change from a given day
- [ ] Customers who come back less over time, for cohort reports

**Afterwards**

- [ ] The answer key lists each effect, its true size, and SQL that measures it

## How it might look

```
Effects
  When  customers.plan  is  premium    orders.total          × 3.0
  When  orders.delivered_late          orders.returned_at    30% have one, else 5%
  Every December                       orders                × 2.0
                                                    + Add an effect
```

## How it could work

- Each effect has a cause, a target and a size. Effects form a graph. Loops are
  refused, with the loop shown.
- Columns are then made in the order of that graph, not in the order of the table.
- An effect may look at its own row and its parents. It may not look at other rows
  of its table, so that it also works in
  [pieces](billion-row-generation.md).
- Effects are stored like facts: a Zod schema in `packages/contracts`, rules in the
  engine, and a place in the recipe.
- "Suggest" can propose effects that fit the design. The user accepts each one.

## Hard parts

- **Effects change totals.** An order's total is the sum of its lines, so "premium
  customers spend more" has to raise quantities or the number of orders. The user
  should see which one it was.
- **Effects and facts can contradict each other.** "Sales double in December" and
  "revenue grows exactly 8% a month" can't both hold. Say so before the job starts,
  as conflicting facts do now.
- **Exact or about right.** A fact is true to the last cent. An effect holds on
  average, so its answer needs a margin that depends on the number of rows.
- **Keep it small.** A full statistics language would be powerful and hardly used.
  Start with weights, multipliers and chances.
- **Columns in any language.** Today's rules recognise English column names. Effects
  name columns directly, so they work for all.

## Out of scope

- Learning effects from a real database. That is
  [U21](../roadmap.md#u21-test-data-shaped-like-production), which could fill in
  these same settings.
- Claims about the real world. The effects are the user's, not research.

## How we would know it works

- For each kind of effect, a large run measures the size that was asked for, within
  the stated margin.
- With no effects, rows are the same as before for the same seed.
- Dates and totals still agree when every kind of effect is on.

## Questions to answer first

- Are multipliers and chances enough, or do data scientists need formulas?
- Should ready-made designs come with believable effects switched on?

## Related

[Machine learning sets](machine-learning-sets.md) are built on this. So are the
more interesting [question sets](question-sets.md).
