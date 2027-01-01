"use client";

import { ON_NPM } from "@/lib/site";
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

const QUESTIONS: Array<{ q: string; a: string; more?: { href: string; label: string } }> = [
  { q: "What does it cost?", a: "Nothing. Relatrix is open source under the Apache 2.0 license, and every feature is in the repository.", more: { href: "/features", label: "All features" } },
  { q: "Do I need a database to use it?", a: "No. You can draw a schema, generate data and download everything as files. Connect a database only if you want Relatrix to create the tables or insert the rows for you." },
  { q: "Can it change tables I already have?", a: "Yes. Relatrix compares your design with the database, lists every change and marks the ones that can fail or delete data. Nothing runs until you have seen the SQL, and it never drops a table that was not in your design.", more: { href: "/database-changes", label: "How changes work" } },
  { q: "PostgreSQL or MySQL?", a: "Both, for drawing, data, imports and changes. Rehearsals and the check on who can see whose rows are for PostgreSQL only, and queries are always timed on PostgreSQL.", more: { href: "/find-problems", label: "What gets tested" } },
  { q: "Is any of the data real?", a: "No. Names, emails and addresses are made up by a data generator. One could match a real person by chance, so don’t send email to the addresses." },
  { q: "Can I get the same data twice?", a: "Yes. Save it as a recipe, and the same file gives the same rows on any computer, on any day.", more: { href: "/teams", label: "Recipes for a team" } },
  { q: "Can I run it myself?", a: "Yes. You need Docker, Node and pnpm on your computer, or a server for your team. There is also a demo mode that runs in the browser alone.", more: { href: "/self-hosting", label: "How to run it" } },
  { q: "Does it send my schema to an AI?", a: "Only when you ask. You add your own key from Anthropic or OpenAI, and it gets a description you typed, or the names and types of tables and columns. It never gets rows.", more: { href: "/coding-assistants", label: "What AI can and can’t do" } },
  { q: "Is it finished?", a: `This is version 1. Everything on this page works today.${ON_NPM ? "" : " The relatrix package is not on npm yet, so you make it from the repository."}`, more: { href: "/npm-package", label: "How to use the package" } },
];

export function Questions(): React.ReactElement {
  // One is open from the start, to show that they do
  const [open, setOpen] = useState<number | null>(0);
  const id = useId();

  return (
    <section className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-10 px-(--gutter) py-(--section) lg:grid-cols-12">
      <div className="lg:col-span-4">
        <Reveal className="lg:sticky lg:top-36">
          <h2 className="mk-display text-[clamp(2.4rem,4.6vw,4.25rem)]">Fair questions, <em>straight answers</em></h2>
        </Reveal>
      </div>
      <div className="lg:col-span-7 lg:col-start-6">
        {QUESTIONS.map(({ q, a, more }, i) => (
          <div key={q} className={cn("mk-question", open === i && "is-open")}>
            <h3>
              <button
                type="button"
                aria-expanded={open === i}
                aria-controls={`${id}-${i}`}
                onClick={() => setOpen(open === i ? null : i)}
                className="flex min-h-18 w-full items-center justify-between gap-6 py-5 text-left font-serif text-[clamp(1.45rem,2vw,1.85rem)] leading-tight tracking-[-0.015em]"
              >
                {q}
                <span aria-hidden="true" className="mk-plus" />
              </button>
            </h3>
            <div id={`${id}-${i}`} className="mk-answer">
              <div>
                <div className="max-w-[60ch] pb-8 text-lg text-pretty text-muted-foreground">
                  <p>{a}</p>
                  {more && <p className="mt-3"><Link href={more.href} className="mk-underline mk-link py-2 text-foreground">{more.label}</Link></p>}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
