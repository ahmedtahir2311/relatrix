import { LinkRows } from "./link-rows";
import { Reveal } from "./reveal";
import { SiteLink } from "./site-link";

const ROWS = [
  { href: "/coding-assistants", title: "Work with an assistant", text: "Claude Code, Cursor and others can propose changes to a design. You accept them, or you don’t." },
  { href: "/import-export", title: "Bring the schema you have", text: "Open a Prisma, Drizzle or SQL file, and take the tables on to Django, Laravel, TypeORM and more." },
  { href: "/find-problems", title: "Look a year ahead", text: "Try your queries on 100 times the rows, and learn which index helps." },
  { href: "/teams", title: "Fill the database in CI", text: "One recipe file gives every developer and every test run the same rows." },
];

/** What the home page has no room for, and where to read on. */
export function Discover(): React.ReactElement {
  return (
    <section className="mx-auto grid max-w-[1440px] gap-x-10 gap-y-10 px-(--gutter) py-(--section) lg:grid-cols-12">
      <Reveal className="lg:col-span-4">
        <div className="lg:sticky lg:top-36">
          <h2 className="mk-display text-[clamp(2.4rem,4.6vw,4.25rem)]">And then <em>it keeps going</em></h2>
          <p className="mt-6"><SiteLink href="/features" className="mk-underline mk-link py-2 text-lg">See all features</SiteLink></p>
        </div>
      </Reveal>
      <div className="lg:col-span-7 lg:col-start-6"><LinkRows rows={ROWS} /></div>
    </section>
  );
}
