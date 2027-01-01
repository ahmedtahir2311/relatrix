"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, Keyboard, LogOut, User as UserIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSignOut } from "@/features/auth";
import { useAuthStore } from "@/stores/auth.store";
import { useUiStore } from "@/stores/ui.store";
import { cn, initialsOf } from "@/lib/utils";
import { VERSION } from "@/lib/site";

/** Everything about the person rather than their work, at the foot of the sidebar. */
export function AccountMenu({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }): React.ReactElement {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const showShortcuts = useUiStore((s) => s.setShortcutsDialog);
  const signOut = useSignOut();

  const onSignOut = async (): Promise<void> => {
    try {
      await signOut.mutateAsync();
    } finally {
      router.replace("/sign-in");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${user?.name ?? "user"}`}
          className={cn(
            "flex min-h-12 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13px] transition-colors hover:bg-sidebar-accent/60 data-[state=open]:bg-sidebar-accent",
            compact && "justify-center px-0",
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[11px] font-semibold text-brand" aria-hidden="true">
            {initialsOf(user?.name)}
          </span>
          {!compact && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate leading-5 font-medium">{user?.name ?? "User"}</span>
                <span className="block truncate text-xs leading-4 text-muted-foreground">{user?.email}</span>
              </span>
              <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel className="flex min-w-0 flex-col gap-0.5 py-2">
          <span className="truncate text-sm font-medium text-foreground">{user?.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account" onClick={onNavigate}>
            <UserIcon aria-hidden="true" />
            Account settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => { onNavigate?.(); showShortcuts(true); }} className="pointer-coarse:hidden">
          <Keyboard aria-hidden="true" />
          Keyboard shortcuts
          <DropdownMenuShortcut>?</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void onSignOut()} disabled={signOut.isPending}>
          <LogOut aria-hidden="true" />
          {signOut.isPending ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
        <p className="px-2 pt-2 pb-1 text-xs text-muted-foreground">Relatrix v{VERSION}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
