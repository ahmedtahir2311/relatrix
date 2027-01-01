import { REPO_URL, SPONSOR_URL } from "@/lib/site";
import { Reveal } from "./reveal";
import { SiteLink } from "./site-link";

const GROUPS = [
  { title: "Build", links: [{ href: "/schema-designer", label: "Schema designer" }, { href: "/import-export", label: "Import and export" }, { href: "/database-changes", label: "Database changes" }, { href: "/coding-assistants", label: "Coding assistants" }] },
  { title: "Test", links: [{ href: "/test-data", label: "Test data" }, { href: "/find-problems", label: "Find problems" }, { href: "/teams", label: "Teams and CI" }, { href: "/examples", label: "Examples" }] },
  { title: "Relatrix", links: [{ href: "/features", label: "All features" }, { href: "/self-hosting", label: "Run it yourself" }, { href: "/security", label: "Security" }, { href: "/sign-in", label: "Sign in" }, { href: "/sign-up", label: "Create an account" }] },
  { title: "Open source", links: [{ href: "/open-source", label: "How it is open" }, { href: REPO_URL, label: "GitHub" }, { href: SPONSOR_URL, label: "Sponsor" }] },
];

export function SiteFooter(): React.ReactElement {
  return (
    <footer className="overflow-hidden">
      <Reveal>
        <p aria-hidden="true" translate="no" className="mk-wordmark px-(--gutter) text-center font-serif text-panel-3 select-none">
          Relatrix
        </p>
      </Reveal>
      <div className="mx-(--gutter) grid grid-cols-2 gap-x-8 gap-y-10 border-t border-border py-12 sm:grid-cols-4 lg:grid-cols-5">
        <p className="text-sm text-muted-foreground max-lg:order-last max-lg:col-span-full">v0.1, preview build. Apache 2.0 license.</p>
        {GROUPS.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="text-sm text-muted-foreground">{g.title}</h2>
            <ul className="mt-2">
              {g.links.map((l) => (
                <li key={l.href}><SiteLink href={l.href} className="mk-underline inline-block py-2">{l.label}</SiteLink></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
