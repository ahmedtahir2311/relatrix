import { Bot, Check } from "lucide-react";
import { MiniPlate } from "./mini-plate";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "It reads", text: "Your assistant sees the designs you picked for it. It gets no passwords, and none of your database’s rows." },
  { title: "It proposes", text: "It sends a change with a plain sentence about why. The change waits beside your design, which stays as it is." },
  { title: "You decide", text: "Accept it and the tables appear. Undo takes them back. Decline it and nothing has happened." },
];

/** An assistant asks for a change, and it stays an outline until someone accepts it. */
export function ProposalScene(): React.ReactElement {
  return (
    <Pin screens={2.5} className="mk-scene">
      <SceneWords heading="A change, from asked to accepted" steps={STEPS} />
      <div role="img" aria-label="Someone asks a coding assistant for discount codes. It reads the shop design and proposes a coupons table, drawn as an outline. When the proposal is accepted, the table becomes part of the design." className="mk-pic mk-ask">
        <div className="mk-ask-talk">
          <p className="is-user">Add discount codes to the shop</p>
          <p translate="no" className="mk-in is-tool" style={during(0.08, 0.06)}><b>get_schema</b> shop, 5 tables</p>
          <p translate="no" className="mk-in is-tool" style={during(0.34, 0.06)}><b>propose_change</b> A coupons table, and which one an order used</p>
        </div>
        <div className="mk-ask-canvas">
          <MiniPlate name="orders" color="#22c55e" at={-1} columns={[{ name: "id", at: -1, key: "primary" }, { name: "total", at: -1 }, { name: "coupon_id", at: 0.46, key: "foreign", className: "is-proposed" }]} />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="mk-draw" style={during(0.74, 0.12)}><path d="M0 68 C 60 68, 40 26, 100 26" vectorEffect="non-scaling-stroke" /></svg>
          <MiniPlate name="coupons" color="#f59e0b" at={0.42} className="is-proposed" columns={[{ name: "id", at: 0.45, key: "primary" }, { name: "code", at: 0.47 }, { name: "percent_off", at: 0.49 }, { name: "expires_at", at: 0.51 }]} />
        </div>
        <div className="mk-ask-card mk-in" style={during(0.52, 0.08)}>
          <Bot aria-hidden="true" strokeWidth={1.5} />
          <p><strong>Claude Code asks</strong>1 table, 1 column, 1 link</p>
          <span className="mk-ask-no">Decline</span>
          <span className="mk-ask-yes"><span>Accept</span><span><Check aria-hidden="true" />Added</span></span>
        </div>
      </div>
    </Pin>
  );
}
