"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, XCircle } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSignIn } from "@/hooks/queries/use-auth";
import { cn } from "@/lib/utils";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type FieldErrors = Partial<Record<"email" | "password", string>>;

export default function SignInPage(): React.ReactElement {
  const router = useRouter();
  const [email, setEmail] = useState("demo@reelatrix.dev");
  const [password, setPassword] = useState("demo1234");
  const [errors, setErrors] = useState<FieldErrors>({});
  const signIn = useSignIn();

  const clearError = (field: keyof FieldErrors) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = schema.safeParse({ email, password });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof FieldErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
      return;
    }
    setErrors({});
    try {
      await signIn.mutateAsync(result.data);
      toast.success("Welcome back");
      router.replace("/");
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
        <h2 className="text-xl font-semibold">Welcome back</h2>
        <p className="text-xs text-muted-foreground">Sign in to continue to your workspace.</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FieldWrapper label="Email" error={errors.email}>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
            placeholder="you@company.com"
            autoComplete="email"
            className={cn("font-mono text-sm", errors.email && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <FieldWrapper
          label="Password"
          error={errors.password}
          extra={
            <Link href="/forgot-password" className="text-[10px] text-muted-foreground hover:text-foreground">
              Forgot?
            </Link>
          }
        >
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
            placeholder="••••••••"
            autoComplete="current-password"
            className={cn("font-mono text-sm", errors.password && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <Button type="submit" className="w-full gap-2" disabled={signIn.isPending}>
          {signIn.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <div className="rounded-md border border-border bg-panel-2 p-3 text-[11px] text-muted-foreground">
        <span className="font-semibold text-foreground">Demo account:</span>{" "}
        <code className="font-mono">demo@reelatrix.dev</code> ·{" "}
        <code className="font-mono">demo1234</code>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        New here?{" "}
        <Link href="/sign-up" className="text-primary hover:underline">Create an account</Link>
      </p>
    </div>
  );
}

function FieldWrapper({
  label,
  error,
  extra,
  children,
}: {
  label: string;
  error?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label
          className={cn(
            "text-[11px] uppercase tracking-wider",
            error ? "text-danger" : "text-muted-foreground",
          )}
        >
          {label}
        </Label>
        {extra}
      </div>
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
