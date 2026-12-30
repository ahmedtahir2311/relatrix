"use client";

import { useEffect } from "react";
import { IS_DEMO } from "@/lib/demo";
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

  // In the demo there is no account to make: its sign-in page opens it with one click
  const [href, label] = user ? ["/dashboard", "Open dashboard"] : IS_DEMO ? ["/sign-in", "Try the demo"] : ["/sign-up", "Create an account"];
  return <PillLink href={href} size={size} className={className}>{label}</PillLink>;
}
