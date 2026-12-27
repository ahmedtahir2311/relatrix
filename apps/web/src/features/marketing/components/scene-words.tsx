import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

interface Props {
  heading: string;
  steps: Array<{ title: string; text: string }>;
  className?: string;
}

/** The words beside a pinned picture. Each step gets an equal share of the scroll. */
export function SceneWords({ heading, steps, className }: Props): React.ReactElement {
  const place = (i: number): CSSProperties => ({ "--i": i }) as CSSProperties;
  return (
    <div className={cn("mk-words", className)} style={{ "--share": 1 / steps.length } as CSSProperties}>
      <h2 className="text-[15px] text-muted-foreground">{heading}</h2>
      <ol className="mk-words-steps">
        {steps.map((s, i) => (
          <li key={s.title} style={place(i)}>
            <h3 className="mk-display text-[clamp(2.6rem,6.2vw,6rem)]">{s.title}</h3>
            <p className="mt-3 max-w-[42ch] text-pretty text-muted-foreground sm:text-lg lg:mt-5">{s.text}</p>
          </li>
        ))}
      </ol>
      <div aria-hidden="true" className="mk-words-rail">{steps.map((s, i) => <span key={s.title} style={place(i)} />)}</div>
    </div>
  );
}

/** When a part starts to move, and how long it takes, as shares of the scroll. */
export const during = (from: number, length: number): CSSProperties => ({ "--at": from, "--for": length }) as CSSProperties;
