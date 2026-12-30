import { ArrowRight } from "lucide-react";
import { Line } from "./line";
import { Reveal } from "./reveal";
import { SiteLink } from "./site-link";

export interface LinkRow {
  href: string;
  title: string;
  text: string;
}

/** Large links, one to a line, each with what waits behind it. */
export function LinkRows({ rows }: { rows: LinkRow[] }): React.ReactElement {
  return (
    <ul>
      {rows.map((r) => (
        <li key={r.href}>
          <Line />
          <Reveal>
            <SiteLink href={r.href} className="mk-row grid grid-cols-[1fr_auto] items-center gap-x-8 gap-y-1.5 py-6 lg:py-7">
              <span className="mk-display mk-row-title text-[clamp(1.8rem,3vw,2.75rem)]">{r.title}</span>
              <ArrowRight className="mk-row-arrow size-6 text-brand" aria-hidden="true" strokeWidth={1.5} />
              <span className="col-span-2 max-w-[60ch] text-pretty text-muted-foreground lg:text-lg">{r.text}</span>
            </SiteLink>
          </Reveal>
        </li>
      ))}
    </ul>
  );
}
