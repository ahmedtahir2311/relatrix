# U30. Machine learning sets

Status: `idea` · Size: M · Part of [Datasets](README.md)

## What it gives users

A dataset for training and testing a model, where the causes are known. The user
picks what to predict (who leaves, which payment is fraud, what next month brings)
and says what drives it. They get the tables, the labels, and the truth behind them.

With real data nobody knows how good a model could be. Here Relatrix can say it: "the
label has 8% noise, so no model can score above this". That helps to

- check a training pipeline from start to end before real data is allowed in
- see whether a method finds the real causes, or only things that go along with them
- teach, with a dataset that has a right answer.

## Today

Facts can hide a duplicate payment or a burst of payments, and can set an exact share
of customers who leave. Who leaves is chosen at random, so there is nothing to learn
from the other columns.

## What it could do

**Kinds of tasks**

- [ ] Yes or no: churn, fraud, late payment
- [ ] A number: the value of a customer, days until delivery
- [ ] A forecast: sales by day, with a trend, seasons and events
- [ ] Recommendations: who buys what, with hidden tastes

**The label**

- [ ] Say what drives it and how strongly, as [effects](cause-and-effect.md)
- [ ] Set how rare it is: 0.5% fraud, to practise with uneven classes
- [ ] Set the noise: the share of labels that go against the causes
- [ ] Labels that become known later, as a chargeback does weeks after a payment

**The sets**

- [ ] Training, validation and test sets, cut at random, by customer or by date
- [ ] No customer in two sets when cut by customer
- [ ] One flat table with features, beside the related tables
- [ ] Later data in which the causes have changed, to test monitoring

**The truth, in a separate file**

- [ ] Each cause and its strength
- [ ] For each row, the chance the label was drawn from
- [ ] The best score any model can expect

**Traps, if wanted**

- [ ] A column that gives the answer away, such as `cancelled_at` when predicting churn
- [ ] A column that goes along with the label without causing it
- [ ] An unfair difference between groups, to test fairness checks

## How it could work

For each row, work out a score from its causes, turn that into a chance, and draw the
label from it. Keep the chance for the truth file. The best possible score follows
from those chances.

The label then changes the rest of the story. A customer who leaves has to stop
ordering, so labels are drawn before the rows that depend on them.

## Hard parts

- **Leaks we cause ourselves.** An ID, a row's place or an empty field may give the
  label away by accident. Needs an automatic test: no single column that was not meant
  to may predict the label well.
- **Too easy.** With clean causes every model scores 99%. Believable noise and mixed
  causes have to be the default.
- **The cut by date.** Features for a day may use only what was known that day.
- **Expectations.** A model trained on this has learned the user's assumptions. The
  product has to say so where the set is made, not only in the docs.

## Out of scope

- Training or hosting models.
- Judging whether a model is fit for real use.

## How we would know it works

- A plain logistic regression finds the causes, in the right order of strength.
- A strong model comes close to the stated best score and does not pass it by more
  than chance allows.
- With all causes switched off, no model does better than guessing.

## Questions to answer first

- Which task comes first? Churn fits the ready-made SaaS design best.
- Do users want related tables, or mostly one flat table?

## Related

Needs [cause and effect](cause-and-effect.md). Goes well with the
[Python package](python-package.md) and [messy data](messy-data.md).
