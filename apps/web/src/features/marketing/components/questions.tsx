"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

const QUESTIONS = [
  { q: "Do I need a database to use it?", a: "No. You can draw a schema, generate data and download everything as files. Connect a database only if you want Relatrix to create the tables or insert the rows for you." },
  { q: "Can it change tables I already have?", a: "Yes. Relatrix compares your design with the database, lists every change and marks the ones that can fail or delete data. Nothing runs until you have seen the SQL, and it never drops a table that was not in your design." },
  { q: "Is any of the data real?", a: "No. Names, emails and addresses are made up by a data generator. One could match a real person by chance, so don’t send email to the addresses." },
  { q: "Can I get the same data twice?", a: "Yes. Set a seed, and the same schema gives the same values each time, apart from dates, which are relative to the day you run it." },
  { q: "Is it finished?", a: "It’s an early version, 0.1. Drawing, generating, exporting and migrating all work today, for PostgreSQL and MySQL." },
];

export function Questions(): React.ReactElement {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();

  return (
    <section className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-12 px-(--gutter) py-(--section) lg:grid-cols-12">
      <Reveal className="lg:col-span-4">
        <h2 className="mk-display text-[clamp(2.4rem,4.6vw,4.25rem)]">Fair questions</h2>
      </Reveal>
      <div className="-mx-4 space-y-1 sm:mx-0 lg:col-span-7 lg:col-start-6">
        {QUESTIONS.map(({ q, a }, i) => (
          <Reveal key={q} order={i}>
            <div className={cn("mk-question", open === i && "is-open")}>
              <h3>
                <button
                  type="button"
                  aria-expanded={open === i}
                  aria-controls={`${id}-${i}`}
                  onClick={() => setOpen(open === i ? null : i)}
                  className="flex min-h-16 w-full items-center justify-between gap-6 rounded-2xl px-4 py-5 text-left text-xl sm:px-6"
                >
                  {q}
                  <ChevronDown className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              </h3>
              <div id={`${id}-${i}`} className="mk-answer">
                <div>
                  <p className="max-w-[60ch] px-4 pb-7 text-lg text-pretty text-muted-foreground sm:px-6">{a}</p>
                </div>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
