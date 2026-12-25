"use client";

import { useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { LANGUAGES } from "../lib/sample-data";
import { Reveal } from "./reveal";

const RTL = new Set(["ar", "ur"]);

export function Languages(): React.ReactElement {
  const [index, setIndex] = useState(0);
  const { lang, label, rows } = LANGUAGES[index];

  return (
    <section className="mx-auto max-w-[1440px] px-(--gutter) py-(--section)">
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-12">
        <Reveal className="lg:col-span-5">
          <h2 className="mk-display max-w-[13ch] text-[clamp(2.4rem,4.6vw,4.25rem)]">
            Names <em>from where your users are</em>
          </h2>
          <p className="mt-5 max-w-[44ch] text-lg text-pretty text-muted-foreground">
            Long German cities, Arabic script, Polish accents: find out what your layout does with them before a customer does.
            Choose from 18 languages and regions.
          </p>
          <div className="mt-8 flex max-w-[460px] flex-wrap gap-2" role="group" aria-label="Language of the sample">
            {LANGUAGES.map((l, i) => (
              <button
                key={l.lang}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className="mk-chip"
              >
                {l.label}
              </button>
            ))}
          </div>
        </Reveal>
        <div className="flex min-h-[340px] flex-col justify-center lg:col-span-7 lg:min-h-[460px]" aria-live="polite">
          <ul key={lang} lang={lang} dir={RTL.has(lang) ? "rtl" : "ltr"} aria-label={`Customers in ${label}`} className="space-y-7">
            {rows.map(([name, city], i) => (
              <li key={name} className="mk-enter" style={{ "--for": "320ms", "--from": "8px", "--after": `${i * 60}ms` } as CSSProperties}>
                <span className={cn("block font-serif leading-[1.2] tracking-[-0.02em]", i === 0 ? "text-[clamp(2.6rem,6.4vw,6rem)]" : "text-[clamp(1.6rem,2.8vw,2.5rem)]")}>
                  {name}
                </span>
                <span className="mt-1 block text-lg text-muted-foreground">{city}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
