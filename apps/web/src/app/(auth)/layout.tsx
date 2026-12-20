"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Database } from "lucide-react";
import { useAuthStore } from "@/stores/auth.store";

export default function AuthLayout({ children }: { children: React.ReactNode }): React.ReactElement {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (hydrated && user) router.replace("/");
  }, [hydrated, user, router]);

  return (
    <div className="grid min-h-screen w-screen grid-cols-1 lg:grid-cols-2">
      {/* Left brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-panel p-10 lg:flex">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/20">
            <Database className="h-4 w-4 text-primary" />
          </div>
          <span className="font-mono text-sm font-semibold">Reelatrix</span>
        </div>

        <div className="space-y-4">
          <h1 className="font-mono text-3xl font-semibold leading-tight">
            Model relational schemas.
            <br />
            <span className="text-primary">Seed real data.</span>
          </h1>
          <p className="max-w-md text-sm text-muted-foreground">
            Visually design your tables, define relationships, and generate
            referentially-correct datasets at scale — all without writing a single
            seed script.
          </p>
        </div>

        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
          v0.1 · Preview build
        </div>

        {/* Decorative grid */}
        <div className="pointer-events-none absolute inset-0 -z-0 opacity-30 [background-image:linear-gradient(var(--border)_1px,transparent_1px),linear-gradient(90deg,var(--border)_1px,transparent_1px)] [background-size:32px_32px]" />
      </div>

      {/* Right form panel */}
      <div className="flex items-center justify-center p-6">{children}</div>
    </div>
  );
}
