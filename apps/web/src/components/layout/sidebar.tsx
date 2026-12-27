"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Database, FlaskConical, LayoutDashboard, Layers, PlugZap, Sparkles, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSchemasList } from "@/features/schemas";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/schemas", label: "Schemas", icon: Layers },
  { href: "/generations", label: "Generations", icon: Sparkles },
  { href: "/lab", label: "Lab", icon: FlaskConical },
  { href: "/connections", label: "Connections", icon: PlugZap },
  { href: "/sql", label: "SQL Editor", icon: Terminal },
];

interface Props {
  /** Taller rows, for the overlay on phones and tablets. */
  touch?: boolean;
  onNavigate?: () => void;
}

export function SidebarContent({ touch = false, onNavigate }: Props): React.ReactElement {
  const pathname = usePathname();
  const schemas = useSchemasList();

  const row = (active: boolean): string =>
    cn(
      "flex items-center rounded-md px-2.5 text-[13px] transition-colors",
      touch ? "min-h-11" : "min-h-8",
      active
        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
        : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
    );

  return (
    <>
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4 -outline-offset-2!"
      >
        {/* Source: design/brand/logo/relatrix-mark.svg (copied by pnpm design:export) */}
        <Image src="/brand/relatrix-mark.svg" alt="" width={28} height={28} loading="eager" />
        <span translate="no" className="text-[15px] font-semibold tracking-tight">Relatrix</span>
      </Link>

      <nav aria-label="Main" className="flex flex-col gap-0.5 p-2">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(row(active), "gap-2.5")}
            >
              <Icon className={cn("size-4", active && "text-brand")} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <nav aria-labelledby={touch ? "nav-schemas-touch" : "nav-schemas"} className="flex min-h-0 flex-1 flex-col border-t border-border">
        <h2 id={touch ? "nav-schemas-touch" : "nav-schemas"} className="px-4.5 pt-3 pb-1.5 text-xs font-medium text-muted-foreground">
          Your schemas
        </h2>
        <div className="flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
          {schemas.isPending ? (
            <div className="space-y-1" aria-hidden="true">
              <div className="h-8 animate-pulse rounded-md bg-muted" />
              <div className="h-8 animate-pulse rounded-md bg-muted" />
            </div>
          ) : schemas.isError ? (
            <button type="button" onClick={() => void schemas.refetch()} className={cn(row(false), "w-full text-left")}>
              Couldn’t load schemas. Try again
            </button>
          ) : schemas.data.length === 0 ? (
            <p className="px-2.5 py-1 text-xs text-muted-foreground">Schemas you create appear here.</p>
          ) : (
            schemas.data.map((s) => {
              const active = pathname === `/schemas/${s.id}` || pathname.startsWith(`/schemas/${s.id}/`);
              return (
                <Link
                  key={s.id}
                  href={`/schemas/${s.id}`}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={s.name}
                  className={cn(row(active), "mb-0.5 justify-between gap-2")}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Database className="size-3.5 shrink-0" aria-hidden="true" />
                    <span translate="no" className="truncate font-mono text-xs">{s.name}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {s.tableCount}
                    <span className="sr-only">{s.tableCount === 1 ? " table" : " tables"}</span>
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </nav>

      <div className="shrink-0 border-t border-border px-4.5 py-3 text-xs text-muted-foreground">v0.1 · Preview build</div>
    </>
  );
}
