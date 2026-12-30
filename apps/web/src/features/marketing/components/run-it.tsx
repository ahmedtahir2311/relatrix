import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Start the parts", text: "One command starts PostgreSQL, Redis and the Lab’s test server in Docker. Only your computer can reach them." },
  { title: "Make it yours", text: "Copy the two example settings files and add secrets of your own. Then create the tables for accounts and designs." },
  { title: "Open it", text: "The web app and the API start together. Sign up, and you are its first user." },
];

const LINES = [
  { at: -1, text: "pnpm install" },
  { at: 0.09, text: "pnpm services:up" },
  { at: 0.36, text: "pnpm secrets:gen" },
  { at: 0.48, text: "pnpm db:migrate" },
  { at: 0.69, text: "pnpm dev" },
];
const PARTS = [
  { at: 0.14, name: "PostgreSQL", does: "Designs and accounts" },
  { at: 0.18, name: "Redis", does: "Jobs and sign-ins" },
  { at: 0.22, name: "Test server", does: "Rehearsals in the Lab" },
  { at: 0.76, name: "API", does: "localhost:3001" },
  { at: 0.82, name: "Web app", does: "localhost:3000" },
];

/** The commands that start Relatrix, and the part each one brings up. */
export function RunIt(): React.ReactElement {
  return (
    <Pin screens={2.5} className="mk-scene is-flipped">
      <div role="img" aria-label={`Five commands, ${LINES.map((l) => l.text).join(", ")}, start five parts: ${PARTS.map((p) => p.name).join(", ")}.`} className="mk-pic mk-run">
        <pre translate="no" className="mk-run-terminal">
          {LINES.map((l) => <span key={l.text} className="mk-in" style={during(l.at, 0.05)}><b>$</b> {l.text}{"\n"}</span>)}
        </pre>
        <ul className="mk-run-parts">
          {PARTS.map((p) => <li key={p.name} style={during(p.at, 0.08)}><strong>{p.name}</strong><span>{p.does}</span></li>)}
        </ul>
      </div>
      <SceneWords heading="From a folder to a running app" steps={STEPS} />
    </Pin>
  );
}
