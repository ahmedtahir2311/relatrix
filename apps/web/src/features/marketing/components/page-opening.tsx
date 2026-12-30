import { Children, cloneElement, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { AccountLink } from "./account-link";
import { OpeningDrift, type OpeningShape } from "./opening-drift";

/** The same heading with each word behind an edge of its own, to come up from one after another. */
function byWord(node: ReactNode, count = { words: 0 }): ReactNode {
  return Children.map(node, (part) => {
    if (typeof part === "string") {
      return part.split(/(\s+)/).filter(Boolean).map((word, i) => (/^\s/.test(word) ? " " : (
        <span key={i} className="mk-word"><span style={{ "--after": `${count.words++ * 55}ms` } as CSSProperties}>{word}</span></span>
      )));
    }
    if (isValidElement<{ children?: ReactNode }>(part)) return cloneElement(part as ReactElement<{ children?: ReactNode }>, undefined, byWord(part.props.children, count));
    return part;
  });
}

/** The top of a page other than the home page. */
export function PageOpening({ title, children, threads = "gather", action = <AccountLink /> }: {
  title: ReactNode;
  children: ReactNode;
  /** The drawing beside the words, on wide screens. */
  threads?: OpeningShape;
  /** What to do next. Null for none. */
  action?: ReactNode;
}): React.ReactElement {
  return (
    <section className="relative">
      <OpeningDrift shape={threads}>
        <h1 className="mk-display max-w-[15ch] text-[clamp(2.8rem,7.2vw,6.75rem)]">{byWord(title)}</h1>
        <p className="mk-enter mt-7 max-w-[52ch] text-xl text-pretty text-muted-foreground" style={{ "--after": "260ms" } as CSSProperties}>{children}</p>
        {action && <div className="mk-enter mt-9 flex flex-wrap items-center gap-x-7 gap-y-4" style={{ "--after": "340ms" } as CSSProperties}>{action}</div>}
      </OpeningDrift>
    </section>
  );
}
