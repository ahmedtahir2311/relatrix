"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useForgotPassword } from "@/features/auth";
import { focusFirstError } from "@/lib/focus-first-error";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
});

export default function ForgotPasswordPage(): React.ReactElement {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const forgot = useForgotPassword();

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = schema.safeParse({ email });
    if (!result.success) {
      setEmailError(result.error.issues[0]?.message ?? "Invalid email");
      focusFirstError(form);
      return;
    }
    setEmailError(null);
    try {
      await forgot.mutateAsync({ email });
      setSent(true);
    } catch (err) {
      const message = String((err as { message?: string })?.message ?? err);
      setEmailError(message);
    }
  };

  if (sent) {
    return (
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
          <p className="text-sm text-pretty text-muted-foreground">
            If an account exists for{" "}
            <span className="font-mono text-foreground">{email}</span>, we sent a reset link. It expires in 1 hour.
          </p>
        </div>

        <div className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => setSent(false)}>
            <Mail className="h-3.5 w-3.5" />
            Use a different email
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/sign-in">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign in
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Forgot your password?</h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Enter the email tied to your account and we&apos;ll send a reset link.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={emailError}>
          <Input
            type="email"
            name="email"
            spellCheck={false}
            value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailError(null); }}
            placeholder="you@company.com"
            autoComplete="email"
          />
        </Field>

        <Button type="submit" size="lg" className="w-full" disabled={forgot.isPending}>
          {forgot.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {forgot.isPending ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <Link href="/sign-in" className="block text-center text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 inline h-3 w-3" />
        Back to sign in
      </Link>
    </div>
  );
}
