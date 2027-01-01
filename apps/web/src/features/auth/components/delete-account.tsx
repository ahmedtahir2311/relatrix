"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDeleteAccount } from "../hooks/use-auth";

export function DeleteAccount(): React.ReactElement {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const remove = useDeleteAccount();

  const onOpenChange = (open: boolean): void => {
    setAsking(open);
    setPassword("");
    setError(null);
  };
  const onConfirm = async (): Promise<void> => {
    if (remove.isPending) return;
    if (!password) return setError("Enter your password");
    setError(null);
    try {
      // Awaited: without a user the page is gone, and callbacks of mutate() with it
      await remove.mutateAsync({ password });
      toast.success("Your account was deleted");
      router.replace("/sign-in");
    } catch (err) {
      setError((err as { message?: string })?.message ?? "Your account could not be deleted");
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2 text-[13px] text-pretty text-muted-foreground">
        <p>
          This deletes your schemas and their versions, jobs and the files they made, saved connections,
          integrations, access keys and shared links. Jobs that are running stop.
        </p>
        <p>
          Your own databases stay as they are, with the rows Relatrix added. Download what you want to keep first:
          we can’t bring anything back.
        </p>
      </div>
      <div className="flex justify-end">
        <Button variant="destructive" onClick={() => onOpenChange(true)}>Delete account</Button>
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={onOpenChange}
        title="Delete your account?"
        description="Everything in it is deleted at once, and can’t be brought back."
        confirmLabel="Delete my account"
        pendingLabel="Deleting…"
        pending={remove.isPending}
        onConfirm={onConfirm}
      >
        <form noValidate onSubmit={(e) => { e.preventDefault(); void onConfirm(); }}>
          <Field label="Your password" error={error}>
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError(null); }}
            />
          </Field>
        </form>
      </ConfirmDialog>
    </div>
  );
}
