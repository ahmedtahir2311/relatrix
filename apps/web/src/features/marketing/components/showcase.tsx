import { FlipCard } from "./flip-card";
import { JobTimeline } from "./job-timeline";
import { OrderScrubber } from "./order-scrubber";
import { Reveal } from "./reveal";

export function Showcase(): React.ReactElement {
  return (
    <section id="try" className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <Reveal>
        <h2 className="mk-display max-w-[16ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
          Try it on <em>a very small shop</em>
        </h2>
        <p className="mt-5 max-w-[56ch] text-lg text-muted-foreground">
          Sample rows and SQL, made by Relatrix and saved on this page. The people are invented.
        </p>
      </Reveal>
      <div className="mt-14 grid gap-5 sm:gap-7 lg:grid-cols-12">
        <Reveal className="lg:col-span-7"><OrderScrubber /></Reveal>
        <Reveal className="lg:col-span-5" order={1}><FlipCard /></Reveal>
        <Reveal className="lg:col-span-12"><JobTimeline /></Reveal>
      </div>
    </section>
  );
}
