"use client";

import { useEffect } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth.store";
import { SchemaIllustration } from "./_components/schema-illustration";
import { VERSION } from "@/lib/site";

function Wordmark(): React.ReactElement {
  return (
    <div className="flex items-center gap-2.5">
      <Image src="/brand/relatrix-mark.svg" alt="" width={32} height={32} loading="eager" />
      <span translate="no" className="text-lg font-semibold tracking-tight">Relatrix</span>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useAuthStore((s) => s.hydrated);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    // That link is opened by people who are signed in, too
    if (hydrated && user && pathname !== "/confirm-email") router.replace("/dashboard");
  }, [hydrated, user, router, pathname]);

  return (
    // The body doesn't scroll, so this does: short phones and zoomed text need it
    <div className="grid h-dvh w-full grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="hidden flex-col justify-between gap-10 border-r border-border bg-panel p-10 lg:flex xl:p-14">
        <Wordmark />
        <div className="space-y-10">
          <SchemaIllustration />
          <div className="space-y-3">
            <p className="text-3xl leading-tight font-semibold tracking-tight text-balance">
              Design your database. Fill it with data that fits.
            </p>
            <p className="max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
              Visually design your tables, define relationships, and generate
              referentially-correct datasets at scale, all without writing a single
              seed script.
            </p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">v{VERSION}</p>
      </div>

      <main className="flex flex-col items-center justify-center gap-10 px-6 py-10">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        {children}
      </main>
    </div>
  );
}
