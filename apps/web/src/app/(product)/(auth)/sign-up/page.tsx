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
import { DemoSignIn, useSignUp } from "@/features/auth";
import { IS_DEMO } from "@/lib/demo";
import { focusFirstError } from "@/lib/focus-first-error";
import { nameSchema, passwordSchema } from "@relatrix/contracts";

const schema = z.object({
  name: nameSchema,
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: passwordSchema,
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

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = schema.safeParse({ name, email, password });
    if (!result.success) {
      const errs: FieldErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as FieldKey;
        if (!errs[f]) errs[f] = issue.message;
      }
      setErrors(errs);
      focusFirstError(form);
      return;
    }
    setErrors({});
    try {
      await signUp.mutateAsync(result.data);
      toast.success("Account created");
      router.replace("/dashboard");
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
        <h1 className="text-2xl font-semibold tracking-tight">Create your account</h1>
        <p className="text-sm text-pretty text-muted-foreground">
          Get started in less than a minute, no credit card required.
        </p>
      </div>

      {IS_DEMO && <DemoSignIn />}

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <Field label="Full Name" error={errors.name}>
          <Input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); clearError("name"); }}
            placeholder="Ada Lovelace"
            autoComplete="name"
           
          />
        </Field>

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

        <Field label="Password" error={errors.password}>
          <Input
            type="password"
            value={password}
            onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
            placeholder="At least 8 characters"
            autoComplete="new-password"
           
          />
        </Field>

        <Button type="submit" size="lg" variant={IS_DEMO ? "outline" : "default"} className="w-full" disabled={signUp.isPending}>
          {signUp.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {signUp.isPending ? "Creating account…" : "Create account"}
        </Button>
      </form>

      <p className="text-center text-xs text-pretty text-muted-foreground">
        The {/* In a new tab: the form stays as it is */}
        <Link href="/privacy" target="_blank" className="font-medium text-brand underline-offset-4 hover:underline">privacy policy</Link>{" "}
        says what we keep about you, and how to delete it.
      </p>

      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="font-medium text-brand underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
