"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail, XCircle } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useForgotPassword } from "@/hooks/queries/use-auth";
import { cn } from "@/lib/utils";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
});

export default function ForgotPasswordPage(): React.ReactElement {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const forgot = useForgotPassword();

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = schema.safeParse({ email });
    if (!result.success) {
      setEmailError(result.error.issues[0]?.message ?? "Invalid email");
      return;
    }
    setEmailError(null);
    try {
      const data = await forgot.mutateAsync({ email });
      setSent(true);
      setResetToken(data.resetToken);
    } catch (err) {
      const message = String((err as { message?: string })?.message ?? err);
      setEmailError(message);
      toast.error("Could not send reset link", { description: message });
    }
  };

  if (sent) {
    return (
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-semibold">Check your email</h2>
          <p className="text-xs text-muted-foreground">
            If an account exists for{" "}
            <span className="font-mono text-foreground">{email}</span>, we sent a reset link. It expires in 1 hour.
          </p>
        </div>

        {resetToken && (
          <div className="rounded-md border border-warn/40 bg-warn/10 p-3 text-[11px] text-warn">
            <p className="font-semibold">Demo mode</p>
            <p className="mt-1 text-muted-foreground">In production this would be emailed. For the demo:</p>
            <Link
              href={`/reset-password?token=${encodeURIComponent(resetToken)}`}
              className="mt-2 block break-all font-mono text-[10px] text-primary hover:underline"
            >
              /reset-password?token={resetToken}
            </Link>
          </div>
        )}

        <div className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => { setSent(false); setResetToken(null); }}>
            <Mail className="mr-2 h-3.5 w-3.5" />
            Use a different email
          </Button>
          <Link href="/sign-in" className="block">
            <Button variant="ghost" className="w-full">
              <ArrowLeft className="mr-2 h-3.5 w-3.5" />
              Back to sign in
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold">Forgot your password?</h2>
        <p className="text-xs text-muted-foreground">
          Enter the email tied to your account and we&apos;ll send a reset link.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label className={cn("text-[11px] uppercase tracking-wider", emailError ? "text-danger" : "text-muted-foreground")}>
            Email
          </Label>
          <Input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
            placeholder="you@company.com"
            autoComplete="email"
            autoFocus
            className={cn("font-mono text-sm", emailError && "border-danger/60 focus-visible:ring-danger/40")}
          />
          {emailError && (
            <p className="flex items-center gap-1 text-[11px] text-danger">
              <XCircle className="h-3 w-3 shrink-0" />
              {emailError}
            </p>
          )}
        </div>

        <Button type="submit" className="w-full gap-2" disabled={forgot.isPending}>
          {forgot.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {forgot.isPending ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <Link href="/sign-in" className="block text-center text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 inline h-3 w-3" />
        Back to sign in
      </Link>
    </div>
  );
}
