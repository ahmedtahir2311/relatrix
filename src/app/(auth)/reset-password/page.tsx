"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useResetPassword } from "@/hooks/queries/use-auth";

function ResetPasswordForm(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [done, setDone] = useState(false);
  const reset = useResetPassword();

  if (!token) {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <h2 className="text-xl font-semibold">Reset link missing</h2>
        <p className="text-xs text-muted-foreground">
          This page expects a <code className="font-mono">?token=</code> query parameter.
          If you got here by accident, start from the forgot password page.
        </p>
        <Link href="/forgot-password" className="block">
          <Button variant="secondary" className="w-full">
            Go to forgot password
          </Button>
        </Link>
      </div>
    );
  }

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    try {
      await reset.mutateAsync({ token, newPassword: password });
      setDone(true);
      setTimeout(() => router.replace("/sign-in"), 2500);
    } catch (err) {
      toast.error("Could not reset password", {
        description: String((err as { message?: string })?.message ?? err),
      });
    }
  };

  if (done) {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-semibold">Password updated</h2>
        <p className="text-xs text-muted-foreground">
          Your password has been reset. Redirecting you to sign in…
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold">Set a new password</h2>
        <p className="text-xs text-muted-foreground">
          Choose a strong password you don&apos;t use anywhere else.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-[11px] uppercase tracking-wider text-muted-foreground">
            New Password
          </Label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            required
            minLength={8}
            autoFocus
            className="font-mono text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm" className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Confirm Password
          </Label>
          <Input
            id="confirm"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat password"
            autoComplete="new-password"
            required
            minLength={8}
            className="font-mono text-sm"
          />
        </div>

        <Button type="submit" className="w-full gap-2" disabled={reset.isPending}>
          {reset.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {reset.isPending ? "Resetting…" : "Reset password"}
        </Button>
      </form>

      <Link href="/sign-in" className="block text-center text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 inline h-3 w-3" />
        Back to sign in
      </Link>
    </div>
  );
}

export default function ResetPasswordPage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex w-full max-w-sm items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
