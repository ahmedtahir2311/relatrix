import { FileCode2 } from "lucide-react";
import { EXPORTS } from "../lib/code-data";
import { MiniPlate } from "./mini-plate";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Drop it in", text: "A Prisma schema, a Drizzle file or SQL. It is read in your browser and never run." },
  { title: "See it drawn", text: "Tables, keys and links are laid out for you. Anything a design can’t hold is listed, not lost quietly." },
  { title: "Take it on", text: "The same tables as SQL, as models for six frameworks, or as a diagram for your docs." },
];
const FORMATS = ["SQL", ...EXPORTS.map((e) => e.name)];

/** One file comes in, is drawn, and leaves in nine forms. */
export function FanOut(): React.ReactElement {
  return (
    <Pin screens={2.5} className="mk-scene is-flipped">
      <div role="img" aria-label={`A Prisma file becomes a drawing of two linked tables, which leaves again as ${FORMATS.join(", ")}.`} className="mk-pic mk-fan">
        <div translate="no" className="mk-fan-file">
          <strong><FileCode2 aria-hidden="true" strokeWidth={1.5} />schema.prisma</strong>
          <pre>{"model Orders {\n  id       Int @id\n  customer Customers …"}</pre>
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="mk-draw is-down mk-fan-in" style={during(0.2, 0.08)}><path d="M50 0 V100" vectorEffect="non-scaling-stroke" /></svg>
        <div className="mk-fan-tables">
          <MiniPlate name="customers" color="#6366f1" at={0.28} columns={[{ name: "id", at: 0.32, key: "primary" }, { name: "email", at: 0.35 }]} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="mk-draw" style={during(0.44, 0.1)}><path d="M0 30 C 60 30, 40 72, 100 72" vectorEffect="non-scaling-stroke" /></svg>
          <MiniPlate name="orders" color="#22c55e" at={0.34} columns={[{ name: "id", at: 0.38, key: "primary" }, { name: "customer_id", at: 0.41, key: "foreign" }]} />
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="mk-draw is-down mk-fan-out" style={during(0.64, 0.1)}>
          {[16.6, 50, 83.4].map((x) => <path key={x} d={`M50 0 C 50 60, ${x} 40, ${x} 100`} vectorEffect="non-scaling-stroke" />)}
        </svg>
        <ul translate="no" className="mk-fan-formats">
          {FORMATS.map((f, i) => <li key={f} className="mk-in" style={during(0.7 + i * 0.022, 0.07)}>{f}</li>)}
        </ul>
      </div>
      <SceneWords heading="From one tool to another" steps={STEPS} />
    </Pin>
  );
}
