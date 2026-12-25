import Link from "next/link";

const LINKS = [
  { href: "/schema-designer", label: "Schema designer" },
  { href: "/test-data", label: "Test data" },
  { href: "/security", label: "Security" },
  { href: "/sign-in", label: "Sign in" },
];

export function SiteFooter(): React.ReactElement {
  return (
    <footer className="overflow-hidden">
      <p aria-hidden="true" translate="no" className="mk-wordmark px-(--gutter) text-center font-serif text-panel-3 select-none">
        Relatrix
      </p>
      <div className="mx-(--gutter) flex flex-col gap-x-8 gap-y-3 border-t border-border py-7 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <p>v0.1, preview build</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-1">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="mk-underline py-2 hover:text-foreground">{l.label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
