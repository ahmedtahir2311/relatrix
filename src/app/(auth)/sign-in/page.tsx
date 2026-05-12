"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSignIn } from "@/hooks/queries/use-auth";

export default function SignInPage(): React.ReactElement {
  const router = useRouter();
  const [email, setEmail] = useState("demo@reelatrix.dev");
  const [password, setPassword] = useState("demo1234");
  const signIn = useSignIn();

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    try {
      await signIn.mutateAsync({ email, password });
      toast.success("Welcome back");
      router.replace("/");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Sign in failed";
      toast.error("Sign in failed", { description: message });
    }
  };

  return (
    <div className="w-full max-w-sm space-y-6">
      <div className="space-y-2 text-center">
        <h2 className="text-xl font-semibold">Welcome back</h2>
        <p className="text-xs text-muted-foreground">
          Sign in to continue to your workspace.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Email
          </Label>
          <Input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoComplete="email"
            required
            className="font-mono text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password" className="text-[11px] uppercase tracking-wider text-muted-foreground">
              Password
            </Label>
            <Link
              href="/forgot-password"
              className="text-[10px] text-muted-foreground hover:text-foreground"
            >
              Forgot?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
            className="font-mono text-sm"
          />
        </div>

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
        <Link href="/sign-up" className="text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
