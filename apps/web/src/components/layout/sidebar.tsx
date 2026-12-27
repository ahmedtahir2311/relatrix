"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { FlaskConical, Layers, LayoutDashboard, PanelLeft, PanelLeftClose, Plug, PlugZap, Sparkles, Terminal } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipIconButton } from "@/components/ui/tooltip-icon-button";
import { useUiStore } from "@/stores/ui.store";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";

// In the order of the work: plan it, fill it, test it. Then the databases it
// goes to and, out of the way at the foot, what is set up once. Each says what
// it is for, so nobody has to know the word first
const GROUPS = [
  {
    name: "Overview",
    links: [{ href: "/dashboard", label: "Dashboard", about: "Everything at a glance", icon: LayoutDashboard }],
  },
  {
    name: "Design and test",
    showName: true,
    links: [
      { href: "/schemas", label: "Schemas", about: "Plan your tables", icon: Layers },
      { href: "/generations", label: "Generations", about: "Fill them with sample data", icon: Sparkles },
      { href: "/lab", label: "Lab", about: "Try changes safely first", icon: FlaskConical },
    ],
  },
  {
    name: "Databases",
    showName: true,
    links: [
      { href: "/connections", label: "Connections", about: "The databases you use", icon: PlugZap },
      { href: "/sql", label: "SQL editor", about: "Ask a database questions", icon: Terminal },
    ],
  },
  { name: "Setup", atFoot: true, links: [{ href: "/integrations", label: "Integrations", about: "AI, test database, email", icon: Plug }] },
];

interface Props {
  /** For the overlay on phones and tablets, which has its own way to close. */
  touch?: boolean;
  /** Icons only, to leave the room to the page. */
  compact?: boolean;
  onNavigate?: () => void;
}

export function SidebarContent({ touch = false, compact = false, onNavigate }: Props): React.ReactElement {
  const pathname = usePathname();
  const toggle = useUiStore((s) => s.toggleSidebar);
  const toggleButton = !touch && (
    <TooltipIconButton
      icon={compact ? <PanelLeft /> : <PanelLeftClose />}
      label={compact ? "Expand sidebar (Ctrl/⌘ .)" : "Collapse sidebar (Ctrl/⌘ .)"}
      side="right"
      onClick={toggle}
      className="text-muted-foreground hover:text-foreground"
    />
  );

  return (
    <>
      <div className={cn("flex h-14 shrink-0 items-center", compact ? "justify-center" : "justify-between pr-2 pl-4")}>
        <Link href="/dashboard" onClick={onNavigate} aria-label={compact ? "Relatrix" : undefined} className="flex items-center gap-2.5 rounded-md">
          {/* Source: design/brand/logo/relatrix-mark.svg (copied by pnpm design:export) */}
          <Image src="/brand/relatrix-mark.svg" alt="" width={28} height={28} loading="eager" />
          {!compact && <span translate="no" className="text-[15px] font-semibold tracking-tight">Relatrix</span>}
        </Link>
        {!compact && toggleButton}
      </div>
      {compact && <div className="flex justify-center pb-1">{toggleButton}</div>}

      <nav aria-label="Main" className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-2", compact ? "gap-3" : "gap-4")}>
        {GROUPS.map(({ name, showName, atFoot, links }) => (
          <div key={name} className={cn(atFoot && "mt-auto", showName && "border-t border-border pt-3")}>
            {showName && !compact && <h2 className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">{name}</h2>}
            <ul aria-label={name} className="flex flex-col gap-0.5">
              {links.map(({ href, label, about, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                const link = (
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    aria-label={compact ? label : undefined}
                    className={cn(
                      "group flex rounded-lg transition-colors",
                      compact ? "h-10 items-center justify-center" : "gap-3 px-3 py-2",
                      active ? "bg-primary/15" : "hover:bg-sidebar-accent",
                    )}
                  >
                    <Icon
                      className={cn("size-[18px] shrink-0 transition-colors", !compact && "mt-px", active ? "text-brand" : "text-muted-foreground group-hover:text-foreground")}
                      aria-hidden="true"
                    />
                    {!compact && (
                      <span className="min-w-0">
                        <span className={cn("block text-sm leading-5", active ? "font-medium text-foreground" : "text-foreground/85")}>{label}</span>
                        <span className="block truncate text-xs leading-4 text-muted-foreground">{about}</span>
                      </span>
                    )}
                  </Link>
                );
                return (
                  <li key={href}>
                    {compact ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{link}</TooltipTrigger>
                        <TooltipContent side="right">
                          <span><strong className="block font-medium">{label}</strong>{about}</span>
                        </TooltipContent>
                      </Tooltip>
                    ) : link}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-2">
        <AccountMenu compact={compact} onNavigate={onNavigate} />
      </div>
    </>
  );
}
