import type { CSSProperties } from "react";
import Link from "next/link";
import { Parallax } from "./parallax";
import { Reveal } from "./reveal";

export function Safety(): React.ReactElement {
  return (
    <section className="mx-auto grid max-w-[1440px] items-center gap-x-10 gap-y-14 px-(--gutter) py-(--section) lg:grid-cols-12">
      <Parallax distance={14} className="lg:col-span-5">
        <div className="mk-print mx-auto max-w-[400px] border-0! bg-transparent! p-0!" style={{ "--tilt": "-1.5deg" } as CSSProperties}>
          <div className="mk-note rounded-lg! px-8 py-9 sm:px-10 sm:py-11">
            <p className="font-serif text-[clamp(1.7rem,2.6vw,2.2rem)] leading-[1.18] italic">Before you hand over a database password</p>
            <ul className="mt-6 space-y-3.5 text-[17px] leading-snug">
              <li>It is encrypted before it is stored.</li>
              <li>You see the SQL before it runs.</li>
              <li>You can skip connecting, and download files.</li>
            </ul>
          </div>
        </div>
      </Parallax>
      <Reveal className="lg:col-span-6 lg:col-start-7">
        <h2 className="mk-display max-w-[14ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
          Careful with <em>your databases</em>
        </h2>
        <p className="mt-5 max-w-[50ch] text-lg text-pretty text-muted-foreground">
          Connection passwords are encrypted with AES-256-GCM. SSL certificates are checked unless you say otherwise. And a
          migration that would delete tables says so first.
        </p>
        <p className="mt-7">
          <Link href="/security" className="mk-underline mk-link py-2 text-lg">Read how your data is protected</Link>
        </p>
      </Reveal>
    </section>
  );
}
