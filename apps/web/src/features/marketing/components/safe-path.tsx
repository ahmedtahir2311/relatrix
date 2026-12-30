import type { CSSProperties } from "react";
import { FileCheck2, Globe, LockKeyhole, ShieldCheck } from "lucide-react";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Locked", text: "The password is encrypted with AES-256-GCM before it is stored. Lists of connections never include it." },
  { title: "Looked up", text: "The address is resolved first. If it leads to a private or internal network, Relatrix doesn’t connect." },
  { title: "Recognized", text: "With SSL on, the server has to prove who it is. You can allow a self-signed certificate for one connection." },
  { title: "Read by you", text: "You see each statement before it runs. If the database has changed since you looked, the update is refused." },
];

const GATES = [
  { icon: LockKeyhole, before: "orange-kettle-41", after: "425ffb145d8c5cb7922f69a1b696410d" },
  { icon: Globe, before: "db.example.com", after: "A public address" },
  { icon: ShieldCheck, before: "Who are you?", after: "Certificate fits db.example.com" },
  { icon: FileCheck2, before: "ALTER TABLE orders …", after: "Read, and approved" },
];

/** What happens between a saved password and the first statement on a database. */
export function SafePath(): React.ReactElement {
  return (
    <Pin screens={3} className="mk-scene">
      <SceneWords heading="On the way to your database" steps={STEPS} />
      <div role="img" aria-label="Four gates on a line that leads to your database: the password is encrypted, the address is checked, the certificate is checked, and you approve the SQL. Each opens in turn." className="mk-pic mk-gates">
        <span className="mk-gates-line" />
        {GATES.map(({ icon: Icon, before, after }, i) => (
          <div key={before} translate="no" className="mk-gate" style={during(i * 0.25 + 0.06, 0.09)}>
            <span className="mk-gate-knot"><Icon aria-hidden="true" strokeWidth={1.5} /></span>
            <p><span>{before}</span><span>{after}</span></p>
          </div>
        ))}
        <p className="mk-gates-end mk-in" style={during(0.93, 0.05) as CSSProperties}>Your database</p>
      </div>
    </Pin>
  );
}
