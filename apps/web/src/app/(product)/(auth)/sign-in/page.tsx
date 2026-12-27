"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DemoSignIn, useSignIn } from "@/features/auth";
import { IS_DEMO } from "@/lib/demo";
import { focusFirstError } from "@/lib/focus-first-error";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type FieldErrors = Partial<Record<"email" | "password", string>>;

export default function SignInPage(): React.ReactElement {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const signIn = useSignIn();

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = schema.safeParse({ email, password });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof FieldErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
      focusFirstError(form);
      return;
    }
    setErrors({});
    try {
      await signIn.mutateAsync(result.data);
      toast.success("Welcome back");
      router.replace("/dashboard");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Sign in failed";
      // Try to map API error to a field
      if (message.toLowerCase().includes("password")) {
        setErrors({ password: message });
      } else if (message.toLowerCase().includes("email") || message.toLowerCase().includes("user")) {
        setErrors({ email: message });
      } else {
        setErrors({ password: message });
      }
    }
  };

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
        <p className="text-sm text-pretty text-muted-foreground">Sign in to continue to your workspace.</p>
      </div>

      {IS_DEMO && <DemoSignIn />}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Email" error={errors.email}>
          <Input
            type="email"
            name="email"
            spellCheck={false}
            value={email}
            onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
            placeholder="you@company.com"
            autoComplete="email"
           
          />
        </Field>

        <Field
          label="Password"
          error={errors.password}
          extra={
            <Link href="/forgot-password" className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Forgot password?
            </Link>
          }
        >
          <Input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
            autoComplete="current-password"
           
          />
        </Field>

        <Button type="submit" size="lg" variant={IS_DEMO ? "outline" : "default"} className="w-full" disabled={signIn.isPending}>
          {signIn.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="font-medium text-brand underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </div>
  );
}
