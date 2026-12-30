import type { CSSProperties } from "react";
import { Heart } from "lucide-react";
import { SPONSOR_URL } from "@/lib/site";
import { Parallax } from "./parallax";
import { PillLink } from "./pill-link";
import { Reveal } from "./reveal";

/** What sponsoring pays for. No sums and no names until there are real ones. */
export function Sponsor(): React.ReactElement {
  return (
    <section className="mx-auto grid max-w-[1440px] items-center gap-x-10 gap-y-14 px-(--gutter) py-(--section) lg:grid-cols-12">
      <Parallax distance={16} className="lg:col-span-5">
        <div className="mk-print mx-auto max-w-[420px] border-0! bg-transparent! p-0!" style={{ "--tilt": "-1.6deg" } as CSSProperties}>
          <div className="mk-note rounded-lg! px-8 py-9 sm:px-10 sm:py-11">
            <p className="font-serif text-[clamp(1.7rem,2.6vw,2.2rem)] leading-[1.18] italic">What a sponsorship pays for</p>
            <ul className="mt-6 space-y-3.5 text-[17px] leading-snug">
              <li>Time to fix bugs and review pull requests</li>
              <li>What is still open on the roadmap</li>
              <li>Hosting a public version</li>
            </ul>
          </div>
        </div>
      </Parallax>
      <Reveal className="lg:col-span-6 lg:col-start-7">
        <h2 className="mk-display max-w-[14ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">If it saves you time, <em>give some back</em></h2>
        <p className="mt-5 max-w-[50ch] text-lg text-pretty text-muted-foreground">
          Relatrix stays free either way, and no feature waits behind a payment. A star, a bug report or telling a colleague helps too.
        </p>
        <PillLink href={SPONSOR_URL} className="mt-9"><Heart className="size-4" aria-hidden="true" />Sponsor on GitHub</PillLink>
      </Reveal>
    </section>
  );
}
