"use client";

import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth.store";
import { useAwaitConfirmation, useResendConfirmation, useUpdateProfile } from "../hooks/use-auth";

const ACTION = "shrink-0 font-medium text-brand underline-offset-4 hover:underline disabled:opacity-60";

/** Above every page while an email address waits to be confirmed. */
export function ConfirmEmailNotice(): React.ReactElement | null {
  const user = useAuthStore((s) => s.user);
  const isWaiting = Boolean(user && (user.mustConfirmEmail || user.pendingEmail));
  useAwaitConfirmation(isWaiting);
  const resend = useResendConfirmation();
  const update = useUpdateProfile();
  if (!user || !isWaiting) return null;

  const address = user.pendingEmail ?? user.email;
  const failed = (title: string) => (err: unknown) => toast.error(title, { description: (err as { message?: string })?.message });
  return (
    <aside aria-label="Confirm your email" className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b border-border bg-panel-3 px-4 py-2 text-xs">
      <p className="min-w-0 text-pretty break-words">
        <strong className="font-semibold">Confirm your email.</strong> Open the link we sent to {address}.
        {user.mustConfirmEmail && " Until then, you can’t connect databases and services, or share."}
      </p>
      <button
        type="button"
        className={ACTION}
        disabled={resend.isPending}
        onClick={() => resend.mutate(undefined, { onSuccess: () => toast.success(`Sent to ${address}`), onError: failed("Could not send it") })}
      >
        {resend.isPending ? "Sending…" : "Send it again"}
      </button>
      {user.pendingEmail && (
        <button
          type="button"
          className={ACTION}
          disabled={update.isPending}
          onClick={() => update.mutate({ email: user.email }, { onError: failed("Could not change it back") })}
        >
          Keep {user.email}
        </button>
      )}
    </aside>
  );
}
