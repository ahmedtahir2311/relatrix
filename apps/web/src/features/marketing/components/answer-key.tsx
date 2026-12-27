import type { CSSProperties } from "react";
import { GROWTH } from "../lib/scene-data";
import { Pin } from "./pin";
import { SceneWords, during } from "./scene-words";

const STEPS = [
  { title: "Say what’s true", text: "“Orders grow 8% a month.” “5% of customers leave.” “One product outsells the rest.” Relatrix makes rows for which it holds." },
  { title: "Then check it", text: "You also get the right answers, to the cent, with the SQL that proves each one. If your dashboard shows another number, the dashboard is wrong." },
];

const amount = (value: number): string => value.toLocaleString("en", { minimumFractionDigits: 2 });
const most = Math.max(...GROWTH.map(([, total]) => total));

/** A chart grows a month at a time, then is printed: the same figures become the answer key. */
export function AnswerKey(): React.ReactElement {
  return (
    <Pin screens={2} className="mk-key">
      <div
        role="img"
        aria-label={`The orders of a small shop by month, from ${amount(GROWTH[0][1])} in ${GROWTH[0][0]} to ${amount(most)} in November. Each month is 8% more than the one before. The same figures are printed as an answer key, and ticked off.`}
        className="mk-key-picture"
      >
        <Sheet />
        <Sheet printed />
        <div className="mk-key-head" />
      </div>
      <SceneWords heading="Test data with an answer key" steps={STEPS} />
    </Pin>
  );
}

/** Drawn twice in the same place: on the screen, and in ink on the paper that comes over it. */
function Sheet({ printed = false }: { printed?: boolean }): React.ReactElement {
  return (
    <div className={printed ? "mk-key-sheet is-printed" : "mk-key-sheet"}>
      <p className="mk-key-title">
        <span>{printed ? "What is the total of orders in each month?" : "orders.total"}</span>
        <span>{printed ? "Answer key" : "+8% a month"}</span>
      </p>
      <ul>
        {GROWTH.map(([month, total], i) => (
          <li key={month} style={{ ...during(0.03 + i * 0.05, 0.07), "--of": total / most } as CSSProperties}>
            <span>{month}</span>
            <i />
            <span>{amount(total)}</span>
            {printed && (
              <svg viewBox="0 0 20 20" fill="none" style={during(0.7 + i * 0.032, 0.04)}>
                <path pathLength={1} d="M4 11 L8.5 15.5 L17 4.5" />
              </svg>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
