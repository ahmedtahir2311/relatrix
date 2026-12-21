"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Loader2, XCircle } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useResetPassword } from "@/features/auth/hooks/use-auth";
import { cn } from "@/lib/utils";
import { passwordSchema } from "@relatrix/contracts";

const schema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type FieldKey = "password" | "confirmPassword";
type FieldErrors = Partial<Record<FieldKey, string>>;

function ResetPasswordForm(): React.ReactElement {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const reset = useResetPassword();

  const clearError = (field: FieldKey) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  if (!token) {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <h2 className="text-xl font-semibold">Reset link missing</h2>
        <p className="text-xs text-muted-foreground">
          This page expects a <code className="font-mono">?token=</code> parameter. Start from the forgot password page.
        </p>
        <Link href="/forgot-password" className="block">
          <Button variant="secondary" className="w-full">Go to forgot password</Button>
        </Link>
      </div>
    );
  }

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = schema.safeParse({ password, confirmPassword });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as FieldKey;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
      return;
    }
    setErrors({});
    setFormError(null);
    try {
      await reset.mutateAsync({ token, newPassword: result.data.password });
      setDone(true);
      setTimeout(() => router.replace("/sign-in"), 2500);
    } catch (err) {
      const message = String((err as { message?: string })?.message ?? err);
      const lc = message.toLowerCase();
      if (lc.includes("token") || lc.includes("expired") || lc.includes("invalid")) {
        setFormError(message);
        toast.error("Could not reset password", { description: message });
      } else if (lc.includes("password")) {
        setErrors({ password: message });
      } else {
        setFormError(message);
      }
    }
  };

  if (done) {
    return (
      <div className="w-full max-w-sm space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-semibold">Password updated</h2>
        <p className="text-xs text-muted-foreground">Your password has been reset. Redirecting you to sign in…</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold">Set a new password</h2>
        <p className="text-xs text-muted-foreground">Choose a strong password you don&apos;t use anywhere else.</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {formError && (
          <div className="flex items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            <XCircle className="h-3.5 w-3.5 shrink-0" />
            {formError}
          </div>
        )}

        <FieldWrapper label="New Password" error={errors.password}>
          <Input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            autoFocus
            className={cn("font-mono text-sm", errors.password && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <FieldWrapper label="Confirm Password" error={errors.confirmPassword}>
          <Input
            type="password"
            value={confirmPassword}
            onChange={(e) => { setConfirmPassword(e.target.value); clearError("confirmPassword"); }}
            placeholder="Repeat password"
            autoComplete="new-password"
            className={cn("font-mono text-sm", errors.confirmPassword && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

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

function FieldWrapper({ label, error, children }: { label: string; error?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div className="space-y-1.5">
      <Label className={cn("text-[11px] uppercase tracking-wider", error ? "text-danger" : "text-muted-foreground")}>
        {label}
      </Label>
      {children}
      {error && (
        <p className="flex items-center gap-1 text-[11px] text-danger">
          <XCircle className="h-3 w-3 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

export default function ResetPasswordPage(): React.ReactElement {
  return (
    <Suspense fallback={<div className="flex w-full max-w-sm items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
