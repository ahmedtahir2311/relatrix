"use client";

import Link from "next/link";
import { usePathname, useParams } from "next/navigation";
import { ChevronRight, Keyboard, Loader2, PanelLeftClose, PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSchema } from "@/hooks/queries/use-schemas";
import { useUiStore } from "@/stores/ui.store";
import { useGenerationStore } from "@/stores/generation.store";

export function Header(): React.ReactElement {
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const toggleShortcuts = useUiStore((s) => s.toggleShortcutsDialog);
  const schema = useSchema(params?.id);
  const genStatus = useGenerationStore((s) => s.status);
  const genJobId = useGenerationStore((s) => s.jobId);
  const genSchemaId = params?.id;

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
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={toggleSidebar} aria-label="Toggle sidebar">
              {sidebarOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeft className="h-4 w-4" />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle sidebar (⌘.)</TooltipContent>
        </Tooltip>
        {genStatus === "running" && genJobId && genSchemaId && (
          <Link
            href={`/schemas/${genSchemaId}/generate?jobId=${genJobId}`}
            className="flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[10px] text-primary hover:bg-primary/20"
          >
            <Loader2 className="h-3 w-3 animate-spin" />
            Generating · {genJobId}
          </Link>
        )}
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
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleShortcuts}
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Keyboard shortcuts (?)</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
