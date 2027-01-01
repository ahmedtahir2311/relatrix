"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useAuthStore } from "@/stores/auth.store";
import { REPO_URL } from "@/lib/site";
import { cn } from "@/lib/utils";
import { AccountLink } from "./account-link";
import { GitHubMark } from "./github-mark";
import { SiteLink } from "./site-link";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/features", label: "Features" },
  { href: "/examples", label: "Examples" },
  { href: "/teams", label: "Teams" },
];
/** The phone's menu has room for everything. */
const MENU = [
  { href: "/#how", label: "How it works" },
  { href: "/features", label: "All features" },
  { href: "/schema-designer", label: "Schema designer" },
  { href: "/import-export", label: "Import and export" },
  { href: "/test-data", label: "Test data" },
  { href: "/database-changes", label: "Database changes" },
  { href: "/find-problems", label: "Find problems" },
  { href: "/coding-assistants", label: "Coding assistants" },
  { href: "/examples", label: "Examples" },
  { href: "/teams", label: "Teams" },
  { href: "/npm-package", label: "npm package" },
  { href: "/self-hosting", label: "Run it yourself" },
  { href: "/security", label: "Security" },
];

export function SiteHeader(): React.ReactElement {
  const signedIn = useAuthStore((s) => s.user !== null);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  // A marker near the top of the page, so nothing runs on every scroll event
  useEffect(() => {
    if (!sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => setScrolled(!entry.isIntersecting));
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div ref={sentinel} aria-hidden="true" className="absolute top-0 h-24 w-px" />
      <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-5 sm:pt-4">
        <div className={cn("mk-nav relative mx-auto max-w-[1080px] rounded-full", scrolled && "is-solid")}>
          <div className="relative flex h-15 items-center justify-between gap-4 pr-2.5 pl-4 sm:pl-5">
            <Link href="/" className="flex items-center gap-2.5 rounded-full" aria-label="Relatrix home">
              <Image src="/brand/relatrix-mark.svg" alt="" width={28} height={28} loading="eager" />
              <span translate="no" className="text-[17px] font-semibold tracking-tight">Relatrix</span>
            </Link>
            <nav aria-label="Site" className="hidden items-center gap-6 whitespace-nowrap md:flex lg:gap-8">
              {/* A tablet has no room for the first, which is a part of the home page */}
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} className={cn("mk-underline py-2 text-[15px] text-foreground/85", l.href === "/#how" && "max-lg:hidden")}>{l.label}</Link>
              ))}
            </nav>
            <div className="flex items-center gap-1.5 md:gap-5">
              <SiteLink href={REPO_URL} aria-label="Relatrix on GitHub" title="Relatrix on GitHub" className="-mr-2.5 hidden size-11 place-items-center rounded-full text-foreground/85 transition-colors hover:text-foreground md:grid">
                <GitHubMark className="size-5" />
              </SiteLink>
              {!signedIn && (
                <SiteLink href="/sign-in" className="mk-underline hidden py-2 text-[15px] whitespace-nowrap text-foreground/85 md:block">Sign in</SiteLink>
              )}
              <AccountLink size="sm" />
              <Dialog.Root open={open} onOpenChange={setOpen}>
                <Dialog.Trigger aria-label="Open menu" className="grid size-11 place-items-center rounded-full md:hidden">
                  <Menu className="size-5" aria-hidden="true" />
                </Dialog.Trigger>
                <Dialog.Portal>
                  <Dialog.Overlay className="mk-backdrop fixed inset-0 z-50 md:hidden" />
                  <Dialog.Content
                    aria-describedby={undefined}
                    className="mk-drawer fixed inset-y-0 right-0 z-50 flex w-[min(84vw,340px)] flex-col border-l border-border bg-panel px-5 pt-5 pb-[max(24px,env(safe-area-inset-bottom))] outline-none md:hidden"
                  >
                    <div className="flex h-11 items-center justify-between">
                      <Dialog.Title className="pl-1 text-muted-foreground">Menu</Dialog.Title>
                      <Dialog.Close aria-label="Close menu" className="grid size-11 place-items-center rounded-full">
                        <X className="size-5" aria-hidden="true" />
                      </Dialog.Close>
                    </div>
                    <nav aria-label="Menu" className="mt-4 flex min-h-0 flex-col overflow-y-auto">
                      {[...MENU, ...(signedIn ? [] : [{ href: "/sign-in", label: "Sign in" }])].map((l) => (
                        <SiteLink key={l.href} href={l.href} onClick={() => setOpen(false)} className="flex min-h-12 shrink-0 items-center rounded-2xl px-1 text-lg active:bg-panel-3">
                          {l.label}
                        </SiteLink>
                      ))}
                      <SiteLink href={REPO_URL} onClick={() => setOpen(false)} className="flex min-h-12 shrink-0 items-center gap-3 rounded-2xl px-1 text-lg active:bg-panel-3">
                        <GitHubMark className="size-5" />
                        GitHub
                      </SiteLink>
                    </nav>
                  </Dialog.Content>
                </Dialog.Portal>
              </Dialog.Root>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
