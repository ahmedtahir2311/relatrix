import type { Metadata } from "next";
import { Closing, LinkRows, PageOpening, Reveal } from "@/features/marketing";
import { CONTRIBUTING_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "All features",
  description: "Everything Relatrix does today: draw and import schemas, generate linked data, update databases safely, find slow queries and leaks, and work with assistants.",
  alternates: { canonical: "/features" },
};

const GROUPS = [
  {
    title: <>Design <em>the tables</em></>,
    rows: [
      { href: "/schema-designer", title: "Draw or type", text: "A canvas and SQL for the same design, checked as you work. Undo, versions to go back to, and a layout in one click." },
      { href: "/import-export", title: "Import and export", text: "In from Prisma, Drizzle, SQL or a live database. Out to nine formats, from SQL to Laravel and Mermaid." },
      { href: "/examples", title: "Ready-made designs", text: "A shop, a SaaS, a clinic and a school, with data that already makes sense." },
      { href: "/coding-assistants", title: "Help from an AI", text: "Draft tables from a sentence, or let your coding assistant propose changes that you accept." },
    ],
  },
  {
    title: <>Fill <em>them</em></>,
    rows: [
      { href: "/test-data", title: "Linked test data", text: "Up to 100,000 rows a table in 18 languages and regions. Totals add up, dates run forward, and every link leads somewhere." },
      { href: "/teams", title: "The same rows everywhere", text: "A recipe file for your repository, with a command, a test helper and a GitHub Action that use it." },
      { href: "/npm-package", title: "In your own code", text: "The relatrix package fills a database from Vitest, Jest, CI or a terminal. With examples to copy." },
    ],
  },
  {
    title: <>Change <em>and test</em></>,
    rows: [
      { href: "/database-changes", title: "Safe updates", text: "See every change with its risk, rehearse it on a full-size copy, and only then run it." },
      { href: "/find-problems", title: "Problems, found early", text: "Slow queries, rows that one customer can see of another, and names that break a page." },
    ],
  },
  {
    title: <>Keep <em>control</em></>,
    rows: [
      { href: "/security", title: "How your data is protected", text: "What is encrypted, what is checked, and what never leaves the server." },
      { href: "/self-hosting", title: "Run it yourself", text: "On a laptop with Docker, on a server for your team, or as a demo with neither." },
      { href: CONTRIBUTING_URL, title: "Work on it with us", text: "It is open source under the Apache 2.0 license. Fixes, ideas and pull requests are welcome." },
    ],
  },
];

export default function FeaturesPage(): React.ReactElement {
  return (
    <>
      <PageOpening threads="spread" title={<>Everything <em>it does today</em></>}>
        No plans and no upgrades: this is all of it, and it is free.
      </PageOpening>
      <div className="py-(--section)">
        {GROUPS.map((g, i) => (
          <section key={i} className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-8 px-(--gutter) py-12 lg:grid-cols-12 lg:py-20">
            <div className="lg:col-span-4">
              <Reveal className="lg:sticky lg:top-36"><h2 className="mk-display text-[clamp(2.4rem,4.6vw,4.25rem)]">{g.title}</h2></Reveal>
            </div>
            <div className="lg:col-span-8"><LinkRows rows={g.rows} /></div>
          </section>
        ))}
      </div>
      <Closing />
    </>
  );
}
