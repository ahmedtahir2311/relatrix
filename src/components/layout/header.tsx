"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import { ChevronRight, PanelLeftClose, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSchema } from "@/hooks/queries/use-schemas";
import { useUiStore } from "@/stores/ui.store";

export function Header(): React.ReactElement {
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const schema = useSchema(params?.id);

  const crumbs: Array<{ label: string; href?: string }> = [];
  if (pathname === "/") crumbs.push({ label: "Dashboard" });
  else if (pathname.startsWith("/connections")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Connections" });
  } else if (pathname.startsWith("/schemas/") && pathname.endsWith("/generate")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({
      label: schema.data?.name ?? params?.id ?? "Schema",
      href: `/schemas/${params?.id}`,
    });
    crumbs.push({ label: "Generate" });
  } else if (pathname.startsWith("/schemas/")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: schema.data?.name ?? params?.id ?? "Schema" });
  }

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-panel px-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar">
          {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
        </Button>
        <nav className="flex items-center gap-1 text-xs">
          {crumbs.map((c, i) => (
            <span key={`${c.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3 w-3 text-muted-foreground" />}
              {c.href ? (
                <Link href={c.href} className="text-muted-foreground hover:text-foreground">
                  {c.label}
                </Link>
              ) : (
                <span className="font-medium text-foreground">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      </div>
    </header>
  );
}
