"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth.store";
import { PillLink } from "./pill-link";

/** The page's main action. Someone already signed in goes straight to their work. */
export function AccountLink({ size, className }: { size?: "sm" | "lg"; className?: string }): React.ReactElement {
  const hydrated = useAuthStore((s) => s.hydrated);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  return (
    <PillLink href={user ? "/dashboard" : "/sign-up"} size={size} className={className}>
      {user ? "Open dashboard" : "Create an account"}
    </PillLink>
  );
}
