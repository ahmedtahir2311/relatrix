"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useCrashReports } from "@/features/integrations";
import { useAuthStore } from "@/stores/auth.store";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const user = useAuthStore((s) => s.user);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    if (!hydrated) hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (hydrated && !user) router.replace("/sign-in");
  }, [hydrated, user, router]);

  if (!hydrated || !user) {
    return <LoadingSpinner fullscreen label="Loading session" />;
  }

  return (
    <AppShell>
      <CrashReports />
      {children}
    </AppShell>
  );
}

/** Only once there is a session: it asks the API what the user connected. */
function CrashReports(): null {
  useCrashReports();
  return null;
}
