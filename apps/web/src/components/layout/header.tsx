"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import { ChevronRight, Loader2, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSchema } from "@/features/schemas";
import { useUiStore } from "@/stores/ui.store";
import { useGenerationStore } from "@/features/generation";
import { cn } from "@/lib/utils";
import { HeaderToolsSlot } from "./header-tools";
import { SchemaSwitcher } from "./schema-switcher";

interface Crumb {
  label: string;
  href?: string;
}

const SECTIONS: Record<string, string> = {
  schemas: "Schemas",
  generations: "Generations",
  connections: "Connections",
  sql: "SQL editor",
  integrations: "Integrations",
  lab: "Lab",
  account: "Account",
};

function crumbsFor(pathname: string, schemaName: string): Crumb[] {
  const [section, id, sub] = pathname.split("/").filter(Boolean);
  if (!section || section === "dashboard") return [{ label: "Dashboard" }];

  // There is no list of recipes to go to
  if (section === "recipes") return [{ label: "Shared recipe" }];

  const crumbs: Crumb[] = [{ label: SECTIONS[section] ?? section, href: `/${section}` }];
  if (section === "schemas" && id) crumbs.push({ label: schemaName, href: `/schemas/${id}` });
  if (section === "schemas" && sub === "generate") crumbs.push({ label: "Generate" });
  if (section === "generations" && id === "progress") crumbs.push({ label: "Progress" });

  // The last one is the current page, not a link
  return crumbs.map((c, i) => (i === crumbs.length - 1 ? { label: c.label } : c));
}

export function Header(): React.ReactElement {
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const setMobileNav = useUiStore((s) => s.setMobileNav);
  const schema = useSchema(params?.id);
  const genStatus = useGenerationStore((s) => s.status);
  const genJobId = useGenerationStore((s) => s.jobId);
  const genPercent = useGenerationStore((s) => Math.round(s.overall.percent));

  // In the editor the schema's own name opens the list
  const inEditor = params?.id !== undefined && pathname === `/schemas/${params.id}`;

  const crumbs = crumbsFor(pathname, schema.data?.name ?? "Schema");

  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-border bg-panel px-2 sm:px-4">
      <div className="flex h-14 min-w-0 flex-1 items-center gap-2">
        <Button
          variant="ghost"
          size="icon-lg"
          className="lg:hidden"
          onClick={() => setMobileNav(true)}
          aria-label="Open navigation"
        >
          <Menu aria-hidden="true" />
        </Button>
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-1 text-[13px]">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1;
              return (
                // Phones show only the current page; the rest is one tap away in the menu
                <li key={`${c.label}-${i}`} className={cn("items-center gap-1", last ? "flex min-w-0" : "hidden sm:flex")}>
                  {i > 0 && (
                    <ChevronRight className="hidden size-3 shrink-0 text-muted-foreground sm:block" aria-hidden="true" />
                  )}
                  {c.href ? (
                    <Link href={c.href} className="block max-w-40 truncate rounded-sm text-muted-foreground transition-colors hover:text-foreground">
                      {c.label}
                    </Link>
                  ) : inEditor ? (
                    <SchemaSwitcher name={c.label} />
                  ) : (
                    <span aria-current="page" className="truncate font-medium text-foreground">{c.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {(genStatus === "running" || genStatus === "connecting") && genJobId && pathname !== "/generations/progress" && (
        <Link
          href={`/generations/progress?jobId=${genJobId}`}
          className="flex h-8 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 text-xs text-brand transition-colors hover:bg-primary/20"
        >
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
          <span className="hidden sm:inline">Generating</span>
          <span className="tabular-nums">{genPercent}%</span>
        </Link>
      )}
      <HeaderToolsSlot />
    </header>
  );
}
