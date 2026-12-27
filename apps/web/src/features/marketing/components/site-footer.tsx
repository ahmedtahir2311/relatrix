import { SiteLink } from "./site-link";

const GROUPS = [
  { title: "Build", links: [{ href: "/schema-designer", label: "Schema designer" }, { href: "/database-changes", label: "Database changes" }, { href: "/examples", label: "Examples" }] },
  { title: "Test", links: [{ href: "/test-data", label: "Test data" }, { href: "/find-problems", label: "Find problems" }, { href: "/teams", label: "Teams and CI" }] },
  { title: "Relatrix", links: [{ href: "/security", label: "Security" }, { href: "/sign-in", label: "Sign in" }, { href: "/sign-up", label: "Create an account" }] },
];

export function SiteFooter(): React.ReactElement {
  return (
    <footer className="overflow-hidden">
      <p aria-hidden="true" translate="no" className="mk-wordmark px-(--gutter) text-center font-serif text-panel-3 select-none">
        Relatrix
      </p>
      <div className="mx-(--gutter) grid grid-cols-2 gap-x-8 gap-y-10 border-t border-border py-12 sm:grid-cols-4">
        <p className="text-sm text-muted-foreground max-sm:order-last max-sm:col-span-2">v0.1, preview build</p>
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
