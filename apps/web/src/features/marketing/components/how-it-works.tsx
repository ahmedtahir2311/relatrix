import type { CSSProperties } from "react";
import { Database, KeyRound, Link2 } from "lucide-react";
import { SAMPLES } from "../lib/sample-data";
import { CUSTOMERS, ORDERS, money } from "../lib/shop";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";
import type { PlateColumn } from "./table-plate";

const STEPS = [
  { title: "Draw it", text: "Add tables and columns on a canvas. Already have one? Import it from your database, or paste the CREATE TABLE statements." },
  { title: "Link it", text: "Drag from one column to another to relate two tables. Relatrix checks the schema as you go and tells you what won’t work." },
  { title: "Fill it", text: "Choose how many rows each table gets, up to 100,000. Orders come after sign-ups, totals add up, and a few customers buy the most." },
  { title: "Send it", text: "Download SQL, CSV or JSON. Or connect a database, and Relatrix creates the tables and inserts the rows for you." },
];

const { customers, orders } = SAMPLES[1];
const SHOWN = 6;
const shownOrders = orders.slice(0, SHOWN);
/** The customers of those orders, so that every thread has both its ends in view. */
const shownCustomers = [...new Set(shownOrders.map(([c]) => c))].sort((a, b) => a - b);

/** One shop, drawn, linked, filled and sent while the page stands still. */
export function HowItWorks(): React.ReactElement {
  const [firstCustomer, firstTotal] = orders[0];
  return (
    <Pin id="how" screens={3} className="mk-how">
      <SceneWords heading="From a drawing to a working database" steps={STEPS} />

      <div
        role="img"
        aria-label={`Two tables, customers and orders. A link joins them, ${customers.length} customers and ${orders.length} orders fill in, and the result leaves as SQL, CSV, JSON or rows in a database.`}
        className="mk-shop"
      >
        <div className="mk-shop-tables">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="mk-shop-link" fill="none" style={during(0.27, 0.13)}>
            <path d="M0 0 C 60 0, 40 100, 100 100" vectorEffect="non-scaling-stroke" />
          </svg>
          <Plate name="customers" color="#6366f1" columns={CUSTOMERS} total={customers.length} at={0} />
          <Plate name="orders" color="#22c55e" columns={ORDERS} total={orders.length} at={0.1} />

          {/* A drawing for each, as each is uncovered at its own time */}
          {shownOrders.map(([c], i) => {
            const from = shownCustomers.indexOf(c) + 0.5;
            return (
              <svg key={i} viewBox={`0 0 100 ${SHOWN}`} preserveAspectRatio="none" className="mk-shop-threads" fill="none" style={during(0.53 + i * 0.03, 0.05)}>
                <path d={`M0 ${from} C 60 ${from}, 40 ${i + 0.5}, 100 ${i + 0.5}`} vectorEffect="non-scaling-stroke" />
              </svg>
            );
          })}
          <ul className="mk-shop-rows">
            {shownCustomers.map((c, i) => <li key={c} style={during(0.46 + i * 0.012, 0.05)}><span>{customers[c - 1][0]}</span></li>)}
          </ul>
          <ul className="mk-shop-rows is-orders">
            {shownOrders.map(([, total], i) => (
              <li key={i} style={during(0.51 + i * 0.03, 0.05)}><span>Order {i + 1}</span><span>{money(total)}</span></li>
            ))}
          </ul>
        </div>

        <ul className="mk-shop-files">
          <File name="shop.sql" at={0.78}>{`INSERT INTO "orders"\n("id", "customer_id", …)\nVALUES (1, ${firstCustomer}, …)`}</File>
          <File name="orders.csv" at={0.82}>{`id,customer_id,total,…\n1,${firstCustomer},${money(firstTotal)},…\n2,${orders[1][0]},${money(orders[1][1])},…`}</File>
          <File name="shop.json" at={0.86}>{`{ "orders": [\n  { "id": 1,\n    "customer_id": ${firstCustomer}, …`}</File>
          <li style={during(0.9, 0.07)} className="is-database">
            <Database aria-hidden="true" strokeWidth={1.4} />
            <span>Or straight into your database</span>
          </li>
        </ul>
      </div>
    </Pin>
  );
}

/** A table whose columns arrive one by one. The numbers are ems, so the drawing scales as a whole. */
function Plate({ name, color, columns, total, at }: { name: string; color: string; columns: PlateColumn[]; total: number; at: number }): React.ReactElement {
  return (
    <div translate="no" className={`mk-shop-plate is-${name}`} style={{ ...during(at, 0.04), "--color": color, "--total": total } as CSSProperties}>
      <p>{name}<span className="mk-shop-count" /></p>
      {columns.map((c, i) => (
        <div key={c.name} style={during(at + 0.03 + i * 0.022, 0.05)} data-key={c.key}>
          {c.key === "primary" ? <KeyRound aria-hidden="true" /> : <Link2 aria-hidden="true" />}
          <span>{c.name}</span>
          <small>{c.type}</small>
        </div>
      ))}
    </div>
  );
}

function File({ name, at, children }: { name: string; at: number; children: string }): React.ReactElement {
  return (
    <li translate="no" style={during(at, 0.07)}>
      <strong>{name}</strong>
      <pre>{children}</pre>
    </li>
  );
}
