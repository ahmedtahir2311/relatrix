import type { CSSProperties } from "react";
import { AccountLink } from "./account-link";

/** The top of a page other than the home page. */
export function PageOpening({ title, children, action = true }: {
  title: React.ReactNode;
  children: React.ReactNode;
  action?: boolean;
}): React.ReactElement {
  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) pt-40 pb-4 sm:pt-52">
      <h1 className="mk-display mk-enter max-w-[15ch] text-[clamp(2.8rem,7.2vw,6.75rem)]" style={{ "--for": "540ms", "--from": "14px" } as CSSProperties}>{title}</h1>
      <p className="mk-enter mt-7 max-w-[52ch] text-xl text-pretty text-muted-foreground" style={{ "--after": "80ms" } as CSSProperties}>{children}</p>
      {action && (
        <div className="mk-enter mt-9" style={{ "--after": "160ms" } as CSSProperties}><AccountLink /></div>
      )}
    </section>
  );
}
