import type { CSSProperties } from "react";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Nothing held back", text: "The app you see, the server behind it and the generator inside it are all in one repository. There is no paid edition." },
  { title: "Yours to change", text: "It is under the Apache 2.0 license. Use it at work, change it, and sell what you build with it. Keep the license text with the code." },
];

const LAYERS = [
  { folder: "apps/web", what: "The canvas, the Lab and these pages" },
  { folder: "apps/api", what: "Accounts, jobs and your connections" },
  { folder: "packages/engine", what: "Turns a design into rows, SQL and code" },
  { folder: "packages/cli", what: "The relatrix command and seed()" },
  { folder: "docs", what: "The security model, and why things are as they are" },
];

/** The repository as a pile of sheets that stands up and opens. */
export function OpenBox(): React.ReactElement {
  return (
    <Pin screens={2} className="mk-scene">
      <SceneWords heading="What is in the repository" steps={STEPS} />
      <div className="mk-pic mk-box">
        <ul>
          {LAYERS.map((l, i) => (
            <li key={l.folder} style={{ ...during(0.04 + i * 0.03, 0.4), "--i": i } as CSSProperties}>
              <span translate="no">{l.folder}</span>
              <span>{l.what}</span>
            </li>
          ))}
        </ul>
      </div>
    </Pin>
  );
}
