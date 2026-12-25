import { AccountLink } from "./account-link";
import { Reveal } from "./reveal";

export function Closing(): React.ReactElement {
  return (
    <section className="px-(--gutter) py-(--section) text-center">
      <Reveal className="mx-auto flex max-w-[900px] flex-col items-center">
        <h2 className="mk-display text-[clamp(2.7rem,7vw,6.5rem)]">
          Start with <em>two tables</em>
        </h2>
        <p className="mt-6 max-w-[44ch] text-lg text-pretty text-muted-foreground">
          Draw them, link them, and ask for a hundred rows. You’ll know quickly whether it helps.
        </p>
        <AccountLink className="mt-9" />
      </Reveal>
    </section>
  );
}
