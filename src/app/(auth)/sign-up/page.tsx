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
import { useSignUp } from "@/hooks/queries/use-auth";
import { cn } from "@/lib/utils";

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type FieldKey = "name" | "email" | "password";
type FieldErrors = Partial<Record<FieldKey, string>>;

export default function SignUpPage(): React.ReactElement {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const signUp = useSignUp();

  const clearError = (field: FieldKey) =>
    setErrors((prev) => { const n = { ...prev }; delete n[field]; return n; });

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = schema.safeParse({ name, email, password });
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
    try {
      await signUp.mutateAsync(result.data);
      toast.success("Account created");
      router.replace("/");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Sign up failed";
      const lc = message.toLowerCase();
      if (lc.includes("email")) setErrors({ email: message });
      else if (lc.includes("name")) setErrors({ name: message });
      else if (lc.includes("password")) setErrors({ password: message });
      else setErrors({ email: message });
    }
  };

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold">Create your account</h2>
        <p className="text-xs text-muted-foreground">
          Get started in less than a minute — no credit card required.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FieldWrapper label="Full Name" error={errors.name}>
          <Input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); clearError("name"); }}
            placeholder="Ada Lovelace"
            autoComplete="name"
            className={cn("text-sm", errors.name && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <FieldWrapper label="Email" error={errors.email}>
          <Input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
            placeholder="you@company.com"
            autoComplete="email"
            className={cn("font-mono text-sm", errors.email && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <FieldWrapper label="Password" error={errors.password}>
          <Input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            className={cn("font-mono text-sm", errors.password && "border-danger/60 focus-visible:ring-danger/40")}
          />
        </FieldWrapper>

        <Button type="submit" className="w-full gap-2" disabled={signUp.isPending}>
          {signUp.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {signUp.isPending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-primary hover:underline">Sign in</Link>
      </p>
    </div>
  );
}

function FieldWrapper({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}): React.ReactElement {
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
