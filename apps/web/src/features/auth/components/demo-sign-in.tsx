"use client";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DEMO_LOGIN } from "@/lib/demo";
import { useSignIn } from "../hooks/use-auth";

/** Opens the demo without an account. The layout goes to the dashboard once there is a session. */
export function DemoSignIn(): React.ReactElement {
  const signIn = useSignIn();
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button
          type="button"
          size="lg"
          className="w-full"
          disabled={signIn.isPending}
          onClick={() => signIn.mutate(DEMO_LOGIN, { onError: (err) => toast.error(err.message) })}
        >
          {signIn.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {signIn.isPending ? "Opening the demo…" : "Try the demo"}
        </Button>
        <p className="text-center text-xs text-pretty text-muted-foreground">
          No account needed. Everything runs in your browser on sample data, so don’t enter real passwords.
        </p>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
