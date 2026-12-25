"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Database, LayoutDashboard, Layers, PlugZap, Sparkles, Terminal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSchemasList } from "@/features/schemas";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/schemas", label: "Schemas", icon: Layers },
  { href: "/generations", label: "Generations", icon: Sparkles },
  { href: "/connections", label: "Connections", icon: PlugZap },
  { href: "/sql", label: "SQL Editor", icon: Terminal },
];

export function Sidebar(): React.ReactElement {
  const pathname = usePathname();
  const schemas = useSchemasList();

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-sidebar">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4">
        {/* Source: design/brand/logo/relatrix-mark.svg (copied by pnpm design:export) */}
        <Image src="/brand/relatrix-mark.svg" alt="" width={32} height={32} loading="eager" />
        <div className="flex flex-col leading-none">
          <span className="text-sm font-semibold tracking-tight">Relatrix</span>
          <span className="text-[10px] text-muted-foreground">DB Generator</span>
        </div>
      </div>

      <nav className="flex flex-col gap-0.5 p-2">
        {NAV.map((n) => {
          const active =
            n.href === "/" ? pathname === "/" : pathname === n.href || pathname?.startsWith(`${n.href}/`);
          const Icon = n.icon;
          return (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {n.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-2 flex items-center justify-between border-t border-border px-3 py-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Schemas
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2">
        {schemas.isLoading ? (
          <div className="space-y-1 px-1">
            <div className="h-7 w-full animate-pulse rounded-md bg-muted/40" />
            <div className="h-7 w-full animate-pulse rounded-md bg-muted/40" />
          </div>
        ) : (
          schemas.data?.map((s) => {
            const active = pathname?.startsWith(`/schemas/${s.id}`);
            return (
              <Link
                key={s.id}
                href={`/schemas/${s.id}`}
                className={cn(
                  "mb-0.5 flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Database className="h-3 w-3 shrink-0" />
                  <span className="truncate font-mono">{s.name}</span>
                </span>
                <span className="shrink-0 text-[10px] text-muted-foreground/70">
                  {s.tableCount}
                </span>
              </Link>
            );
          })
        )}
      </div>

      <div className="border-t border-border px-4 py-3 text-[10px] text-muted-foreground">
        v1.0 · MVP · open-source
      </div>
    </aside>
  );
}
