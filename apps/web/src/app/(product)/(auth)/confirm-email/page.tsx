"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirmEmail } from "@/features/auth";
import { useAuthStore } from "@/stores/auth.store";

// A button, not at once: mail programs open links to check them, and that
// must not confirm an address nobody has looked at
function ConfirmEmail(): React.ReactElement {
  const token = useSearchParams().get("token") ?? "";
  const isSignedIn = useAuthStore((s) => s.user !== null);
  const confirm = useConfirmEmail();
  const next = isSignedIn ? { href: "/dashboard", label: "Go to Relatrix" } : { href: "/sign-in", label: "Sign in" };

  if (!token) {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">This link is incomplete</h1>
        <p className="text-sm text-pretty text-muted-foreground">Open the link from your email again, or sign in and ask for a new one.</p>
        <Button asChild variant="secondary" className="w-full"><Link href={next.href}>{next.label}</Link></Button>
      </div>
    );
  }

  if (confirm.isSuccess) {
    return (
      <div role="status" className="w-full max-w-sm space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Your email is confirmed</h1>
        <p className="text-sm text-pretty text-muted-foreground">You can connect databases and share your work now.</p>
        <Button asChild size="lg" className="w-full"><Link href={next.href}>{next.label}</Link></Button>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Confirm your email</h1>
        <p className="text-sm text-pretty text-muted-foreground">This tells us that the address is yours.</p>
      </div>
      {confirm.isError && (
        <div role="alert" className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-left text-xs text-danger">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {(confirm.error as { message?: string })?.message ?? "Could not confirm it. Please try again."}
        </div>
      )}
      <Button size="lg" className="w-full" disabled={confirm.isPending} onClick={() => confirm.mutate({ token })}>
        {confirm.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        {confirm.isPending ? "Confirming…" : "Confirm email"}
      </Button>
      {confirm.isError && <Link href={next.href} className="block text-sm text-muted-foreground hover:text-foreground">{next.label}</Link>}
    </div>
  );
}

export default function ConfirmEmailPage(): React.ReactElement {
  return (
    <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />}>
      <ConfirmEmail />
    </Suspense>
  );
}
