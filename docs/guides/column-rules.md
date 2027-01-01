# Column rules

The generator goes by the names of columns. Some things a name can't say: that an
invoice belongs to the tenant of its subscription, or that a balance is the sum of its
movements. For those, a column's `fakerProvider` can hold a rule. The templates in
`packages/contracts/src/templates/` use them.

| Rule | On | What it does |
| --- | --- | --- |
| `via:subscription_id` | A foreign key | Takes the parent from another parent: `invoices.tenant_id` is the tenant of the subscription |
| `within:customer_id` | A foreign key | Only picks rows of the same customer. Also works through something both share: `shipment_items.order_item_id` with `within:shipment_id` is an item of the shipment's order |
| `match:name:Free=0,Pro=4900` | Any column | Goes by the value of another column of the row. `*=1` is for the rest |
| `sum:orders.total`, `avg:orders.total` | A number | Adds up a column of the rows that point here |
| `count:orders` | A number | Counts the rows that point here |

Good to know:

- Rules need realistic data to be on.
- When nothing fits a `within:` rule, the column is left empty if it may be, and keeps
  any parent if it may not.
- Leave out the children per parent on a column with `via:` or `within:`. The rule
  decides, so a limit there isn't kept.
- A rule gives way to a fact in the answer key about the same link.

The code is `packages/engine/src/generate/column-rules.ts`. To add a template, write it in
`packages/contracts/src/templates/`. The tests check that its rules name columns that are
there, and `scenarios.int-spec.ts` loads it into PostgreSQL and MySQL.
