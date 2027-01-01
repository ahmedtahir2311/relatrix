import type { CSSProperties } from "react";
import { CONTRIBUTING_URL, REPO_URL } from "@/lib/site";
import { Parallax } from "./parallax";
import { Reveal } from "./reveal";
import { SiteLink } from "./site-link";

/** On the home page: that it is free, where it lives, and that help is welcome. */
export function OpenSourceNote(): React.ReactElement {
  return (
    <section id="open-source" className="mx-auto scroll-mt-24 grid grid-cols-1 max-w-[1440px] items-center gap-x-10 gap-y-14 px-(--gutter) py-(--section) lg:grid-cols-12">
      <Reveal className="lg:col-span-6">
        <h2 className="mk-display max-w-[13ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">Open source, <em>open to you</em></h2>
        <p className="mt-5 max-w-[50ch] text-lg text-pretty text-muted-foreground">
          Relatrix is free under the Apache 2.0 license, and every feature is in the repository. Read it, change it, and run it where you like.
        </p>
        <p className="mt-4 max-w-[50ch] text-lg text-pretty">
          Collaborators are welcome. Fix a bug, suggest a feature, improve the docs, or send us a schema that breaks it.
        </p>
        <p className="mt-7 flex flex-wrap gap-x-8 gap-y-2 text-lg">
          <SiteLink href={CONTRIBUTING_URL} className="mk-underline mk-link py-2">How to contribute</SiteLink>
          <SiteLink href={REPO_URL} className="mk-underline mk-link py-2">See the code on GitHub</SiteLink>
        </p>
      </Reveal>
      <Parallax distance={18} className="lg:col-span-5 lg:col-start-8">
        <div className="mk-print" style={{ "--tilt": "1.4deg" } as CSSProperties}>
          <pre translate="no" tabIndex={0} aria-label="How to try Relatrix on your computer" className="overflow-x-auto bg-background p-6 font-mono text-[13px] leading-8 sm:p-8">
            <span className="text-brand">$</span> git clone {REPO_URL}.git{"\n"}
            <span className="text-brand">$</span> cd relatrix{"\n"}
            <span className="text-brand">$</span> pnpm install
          </pre>
        </div>
      </Parallax>
    </section>
  );
}
