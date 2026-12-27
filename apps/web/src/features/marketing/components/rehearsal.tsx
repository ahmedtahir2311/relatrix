import type { CSSProperties } from "react";
import Link from "next/link";
import { REHEARSAL, type Step } from "../lib/scene-data";
import { Pin } from "./pin";

const { length, rows, direct, safer } = REHEARSAL;
/** One request arrives this often. */
const EVERY = 4;
const REQUESTS = Array.from({ length: Math.floor((length - 2) / EVERY) }, (_, i) => 2 + i * EVERY);

/** When a request that arrives at `time` is answered. */
function answered(time: number, steps: Step[]): number {
  const wait = steps.find((s) => s.blocks && time >= s.from && time < s.to);
  return wait ? answered(wait.to, steps) : time;
}

/** One change, twice, against the same clock: the scroll is the time. */
export function Rehearsal({ more = false }: { more?: boolean }): React.ReactElement {
  return (
    <Pin screens={2} className="mk-rehearsal">
      <div className="mk-rehearsal-words">
        <h2 className="mk-display text-[clamp(2.1rem,min(5.6vw,8svh),5.25rem)]">Rehearse the change <em>before you make it</em></h2>
        <p className="max-w-[46ch] text-pretty text-muted-foreground sm:text-lg">
          Relatrix tries your next update on a full-size copy, while others keep using it. You see who has to wait, and how to shorten it.{" "}
          {more && <Link href="/database-changes" className="mk-underline mk-link py-2 text-foreground">More on changes</Link>}
        </p>
      </div>
      <div className="mk-lanes">
        <Lane title="All at once" longest={direct.longestWait} steps={direct.steps} />
        <Lane title="In small steps" longest={safer.longestWait} steps={safer.steps} calm />
        <p className="mk-lanes-note">
          Each line is a request, from asked to answered. Waits measured while adding a link from orders to customers, on a copy with {rows.toLocaleString("en")} rows. The requests are drawn, one every {EVERY} ms.
        </p>
      </div>
    </Pin>
  );
}

function Lane({ title, longest, steps, calm = false }: { title: string; longest: number; steps: Step[]; calm?: boolean }): React.ReactElement {
  const share = (ms: number): string => `${(ms / length) * 100}%`;
  return (
    <section aria-label={title} className={calm ? "mk-lane is-calm" : "mk-lane"} style={{ "--longest": longest, "--reached": longest / length } as CSSProperties}>
      <header>
        <h3>{title}</h3>
        {/* The number counts up in CSS, so it is read out from here */}
        <p><span className="sr-only">Longest wait: {longest} milliseconds</span><span aria-hidden="true">Longest wait <b className="mk-lane-count" /></span></p>
      </header>
      <ol className="mk-lane-steps">
        {steps.map((s) => (
          <li key={s.name} data-blocks={s.blocks || undefined} style={{ left: share(s.from), width: share(s.to - s.from) }}>
            <span className={s.to - s.from < 15 ? "sr-only" : undefined}>{s.name}</span>
          </li>
        ))}
      </ol>
      <svg viewBox={`0 0 ${length} ${REQUESTS.length}`} preserveAspectRatio="none" fill="none" aria-hidden="true">
        {REQUESTS.map((time, i) => {
          const end = answered(time, steps);
          // A request that did not wait still shows, as a dot
          return <path key={time} d={`M${time} ${i + 0.5} H${Math.max(end, time + 0.01)}`} vectorEffect="non-scaling-stroke" data-waits={end > time || undefined} />;
        })}
      </svg>
    </section>
  );
}
