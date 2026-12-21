"use client";

import Link from "next/link";
import { usePathname, useParams, useRouter } from "next/navigation";
import { ChevronRight, Keyboard, LogOut, Loader2, PanelLeftClose, PanelLeft, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSchema } from "@/features/schemas/hooks/use-schemas";
import { useUiStore } from "@/stores/ui.store";
import { useGenerationStore } from "@/features/generation/stores/generation.store";
import { useAuthStore } from "@/stores/auth.store";
import { useSignOut } from "@/features/auth/hooks/use-auth";

export function Header(): React.ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const toggleShortcuts = useUiStore((s) => s.toggleShortcutsDialog);
  const user = useAuthStore((s) => s.user);
  const signOut = useSignOut();

  const initials = user?.name
    ? user.name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
    : "?";

  const onSignOut = async (): Promise<void> => {
    try {
      await signOut.mutateAsync();
    } finally {
      router.replace("/sign-in");
    }
  };
  const schema = useSchema(params?.id);
  const genStatus = useGenerationStore((s) => s.status);
  const genJobId = useGenerationStore((s) => s.jobId);
  const genSchemaId = params?.id;

  const crumbs: Array<{ label: string; href?: string }> = [];
  if (pathname === "/") crumbs.push({ label: "Dashboard" });
  else if (pathname === "/schemas") {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Schemas" });
  } else if (pathname === "/account") {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Account" });
  } else if (pathname.startsWith("/connections")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Connections" });
  } else if (pathname.startsWith("/schemas/") && pathname.endsWith("/generate")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Schemas", href: "/schemas" });
    crumbs.push({
      label: schema.data?.name ?? params?.id ?? "Schema",
      href: `/schemas/${params?.id}`,
    });
    crumbs.push({ label: "Generate" });
  } else if (pathname.startsWith("/schemas/")) {
    crumbs.push({ label: "Dashboard", href: "/" });
    crumbs.push({ label: "Schemas", href: "/schemas" });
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

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-md border border-border bg-panel-2 px-2 py-1 text-xs transition hover:bg-panel-3"
              aria-label="User menu"
            >
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/20 text-[10px] font-semibold text-primary">
                {initials}
              </div>
              <span className="hidden font-medium sm:inline">{user?.name ?? "User"}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="flex flex-col gap-0.5 py-2">
              <span className="text-xs font-medium">{user?.name}</span>
              <span className="font-mono text-[10px] text-muted-foreground">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/account")} className="text-xs">
              <UserIcon className="mr-2 h-3.5 w-3.5" />
              Account settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onSignOut} disabled={signOut.isPending} className="text-xs">
              <LogOut className="mr-2 h-3.5 w-3.5" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
