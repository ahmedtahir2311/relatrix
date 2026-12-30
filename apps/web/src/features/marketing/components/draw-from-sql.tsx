import { CircleAlert, Check } from "lucide-react";
import { MiniPlate } from "./mini-plate";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Type it", text: "Drag tables onto the canvas, or write CREATE TABLE in the SQL drawer. It is one design, so each follows the other." },
  { title: "Hear about it", text: "The design is checked as you work. Here a link joins text to a number, which no database would accept." },
  { title: "Put it right", text: "Change the type and the warning goes. You find it here, not halfway through a migration." },
];

/** null is the type that is put right. */
const LINES: Array<string | null> = [
  "CREATE TABLE customers (",
  "  id SERIAL PRIMARY KEY,",
  "  full_name TEXT NOT NULL",
  ");",
  "",
  "CREATE TABLE orders (",
  "  id SERIAL PRIMARY KEY,",
  null,
  "    REFERENCES customers(id),",
  "  total DECIMAL NOT NULL",
  ");",
];
/** When each line has been written. The columns arrive with theirs. */
const at = (line: number): number => 0.01 + line * 0.024;

/** SQL that is typed becomes tables, and a link that can't work is noticed and put right. */
export function DrawFromSql(): React.ReactElement {
  return (
    <Pin screens={2.5} className="mk-scene">
      <SceneWords heading="One design, two ways to write it" steps={STEPS} />
      <div role="img" aria-label="CREATE TABLE statements on the left become two linked tables on the right. The link from orders to customers has the wrong type, is marked, and turns right when VARCHAR is changed to INTEGER." className="mk-pic mk-ddl">
        <pre translate="no" className="mk-ddl-sheet">
          {LINES.map((line, i) => (
            <span key={i} style={during(at(i), 0.02)}>
              {line ?? <>{"  customer_id "}<b className="mk-swap"><i>VARCHAR</i><i>INTEGER</i></b></>}
              {"\n"}
            </span>
          ))}
        </pre>
        <div className="mk-ddl-tables">
          <MiniPlate name="customers" color="#6366f1" at={at(0)} columns={[{ name: "id", at: at(1), key: "primary" }, { name: "full_name", at: at(2) }]} />
          <MiniPlate name="orders" color="#22c55e" at={at(5)} columns={[{ name: "id", at: at(6), key: "primary" }, { name: "customer_id", at: at(7), key: "foreign" }, { name: "total", at: at(9) }]} />
          {/* Round the side when the tables are above each other, across when they are beside each other */}
          {[["is-tall is-down", "M100 0 C -30 0, -30 100, 100 100"], ["is-wide", "M0 0 C 60 0, 40 100, 100 100"]].map(([shape, d]) => (
            <svg key={shape} viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className={`mk-draw mk-ddl-link ${shape}`} style={during(0.3, 0.06)}>
              <path d={d} vectorEffect="non-scaling-stroke" />
            </svg>
          ))}
        </div>
        <div className="mk-ddl-notes">
          <p className="is-wrong"><CircleAlert aria-hidden="true" />FK type mismatch: orders.customer_id (VARCHAR) → customers.id (SERIAL)</p>
          <p className="is-right"><Check aria-hidden="true" />No problems found</p>
        </div>
      </div>
    </Pin>
  );
}
