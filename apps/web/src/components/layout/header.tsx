"use client";

import Link from "next/link";
import { usePathname, useParams, useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Keyboard, LogOut, Loader2, Menu, PanelLeftClose, PanelLeft, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSchema } from "@/features/schemas";
import { useUiStore } from "@/stores/ui.store";
import { useGenerationStore } from "@/features/generation";
import { useAuthStore } from "@/stores/auth.store";
import { useSignOut } from "@/features/auth";
import { cn, initialsOf } from "@/lib/utils";

interface Crumb {
  label: string;
  href?: string;
}

const SECTIONS: Record<string, string> = {
  schemas: "Schemas",
  generations: "Generations",
  connections: "Connections",
  sql: "SQL Editor",
  lab: "Lab",
  recipes: "Recipes",
  account: "Account",
};

function crumbsFor(pathname: string, schemaName: string): Crumb[] {
  const [section, id, sub] = pathname.split("/").filter(Boolean);
  if (!section || section === "dashboard") return [{ label: "Dashboard" }];

  const crumbs: Crumb[] = [
    { label: "Dashboard", href: "/dashboard" },
    { label: SECTIONS[section] ?? section, href: `/${section}` },
  ];
  if (section === "schemas" && id) crumbs.push({ label: schemaName, href: `/schemas/${id}` });
  if (section === "schemas" && sub === "generate") crumbs.push({ label: "Generate" });
  if (section === "generations" && id === "progress") crumbs.push({ label: "Progress" });

  // There is no list of recipes to go to
  if (section === "recipes") return [crumbs[0], { label: "Shared recipe" }];

  // The last one is the current page, not a link
  return crumbs.map((c, i) => (i === crumbs.length - 1 ? { label: c.label } : c));
}

export function Header(): React.ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setMobileNav = useUiStore((s) => s.setMobileNav);
  const toggleShortcuts = useUiStore((s) => s.toggleShortcutsDialog);
  const user = useAuthStore((s) => s.user);
  const signOut = useSignOut();
  const schema = useSchema(params?.id);
  const genStatus = useGenerationStore((s) => s.status);
  const genJobId = useGenerationStore((s) => s.jobId);
  const genPercent = useGenerationStore((s) => Math.round(s.overall.percent));

  const crumbs = crumbsFor(pathname, schema.data?.name ?? "Schema");

  const onSignOut = async (): Promise<void> => {
    try {
      await signOut.mutateAsync();
    } finally {
      router.replace("/sign-in");
    }
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-panel px-2 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <Button
          variant="ghost"
          size="icon-lg"
          className="lg:hidden"
          onClick={() => setMobileNav(true)}
          aria-label="Open navigation"
        >
          <Menu aria-hidden="true" />
        </Button>
        <TooltipIconButton
          icon={sidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
          label={sidebarOpen ? "Hide sidebar (Ctrl/⌘ .)" : "Show sidebar (Ctrl/⌘ .)"}
          className="hidden lg:inline-flex"
          onClick={toggleSidebar}
        />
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
                  ) : (
                    <span aria-current="page" className="truncate font-medium text-foreground">{c.label}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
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
        <TooltipIconButton
          icon={<Keyboard />}
          label="Keyboard shortcuts (?)"
          className="hidden lg:inline-flex"
          onClick={toggleShortcuts}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-9 items-center gap-2 rounded-lg px-1.5 text-[13px] transition-colors hover:bg-panel-2 data-[state=open]:bg-panel-2"
              aria-label={`Account menu for ${user?.name ?? "user"}`}
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-primary/20 text-[11px] font-semibold text-brand" aria-hidden="true">
                {initialsOf(user?.name)}
              </span>
              <span className="hidden max-w-40 truncate font-medium sm:inline">{user?.name ?? "User"}</span>
              <ChevronDown className="hidden size-3.5 text-muted-foreground sm:block" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 py-2">
              <span className="truncate text-sm font-medium text-foreground">{user?.name}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/account">
                <UserIcon aria-hidden="true" />
                Account settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onSignOut} disabled={signOut.isPending}>
              <LogOut aria-hidden="true" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
