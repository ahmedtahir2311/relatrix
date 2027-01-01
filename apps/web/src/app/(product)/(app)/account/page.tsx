"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, LogOut, Save, Trash2, User as UserIcon } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DeleteAccount, useChangePassword, useSignOut, useUpdateProfile } from "@/features/auth";
import { useAuthStore } from "@/stores/auth.store";
import { focusFirstError } from "@/lib/focus-first-error";
import { initialsOf } from "@/lib/utils";
import { nameSchema, passwordSchema as passwordRules } from "@relatrix/contracts";

const profileSchema = z.object({
  name: nameSchema,
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordRules,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ProfileErrors = Partial<Record<"name" | "email" | "password", string>>;
type PasswordErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;

export default function AccountSettingsPage(): React.ReactElement {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [emailPassword, setEmailPassword] = useState("");
  const [profileErrors, setProfileErrors] = useState<ProfileErrors>({});

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordErrors, setPasswordErrors] = useState<PasswordErrors>({});

  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const signOut = useSignOut();

  // Re-sync local fields whenever the store's user object changes (sign-in,
  // hydrate, or a successful profile update), adjusted directly during
  // render rather than in an effect (see connection-form.tsx for why).
  const [prevUser, setPrevUser] = useState(user);
  if (user !== prevUser) {
    setPrevUser(user);
    if (user) { setName(user.name); setEmail(user.email); }
  }

  const isNewEmail = Boolean(user) && email !== user?.email;
  const profileDirty = user && (name !== user.name || email !== user.email);
  const initials = initialsOf(user?.name);

  const clearProfileError = (f: keyof ProfileErrors) =>
    setProfileErrors((p) => { const n = { ...p }; delete n[f]; return n; });
  const clearPasswordError = (f: keyof PasswordErrors) =>
    setPasswordErrors((p) => { const n = { ...p }; delete n[f]; return n; });

  const onSaveProfile = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = profileSchema.safeParse({ name, email });
    if (!result.success) {
      const errs: ProfileErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof ProfileErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setProfileErrors(errs);
      focusFirstError(form);
      return;
    }
    if (isNewEmail && !emailPassword) {
      setProfileErrors({ password: "Enter your password to change your email" });
      focusFirstError(form);
      return;
    }
    setProfileErrors({});
    try {
      // Only what changed: sending the address they have takes back a change that waits
      const updated = await updateProfile.mutateAsync({
        ...(name !== user?.name && { name: result.data.name }),
        ...(isNewEmail && { email: result.data.email, currentPassword: emailPassword }),
      });
      setEmailPassword("");
      if (isNewEmail && updated.pendingEmail) {
        // The form shows the address that counts until then
        setEmail(updated.email);
        toast.success("Check your email", { description: `To change your address, open the link we sent to ${updated.pendingEmail}.` });
      } else toast.success("Profile updated");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Could not update profile";
      const lc = message.toLowerCase();
      if (lc.includes("password")) setProfileErrors({ password: message });
      else if (lc.includes("email")) setProfileErrors({ email: message });
      else if (lc.includes("name")) setProfileErrors({ name: message });
      else toast.error("Could not update profile", { description: message });
    }
  };

  const onChangePassword = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    const form = e.currentTarget;
    const result = passwordSchema.safeParse({ currentPassword, newPassword, confirmPassword });
    if (!result.success) {
      const errs: PasswordErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof PasswordErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setPasswordErrors(errs);
      focusFirstError(form);
      return;
    }
    setPasswordErrors({});
    try {
      await changePassword.mutateAsync({ currentPassword, newPassword });
      toast.success("Password changed");
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Could not change password";
      const lc = message.toLowerCase();
      if (lc.includes("current") || lc.includes("incorrect") || lc.includes("wrong")) {
        setPasswordErrors({ currentPassword: message });
      } else if (lc.includes("password")) {
        setPasswordErrors({ newPassword: message });
      } else {
        toast.error("Could not change password", { description: message });
      }
    }
  };

  const onSignOut = async (): Promise<void> => {
    try { await signOut.mutateAsync(); } finally { router.replace("/sign-in"); }
  };

  if (!user) return <div />;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
        <PageHeader title="Account settings" description="Manage your profile, password, and session." />

        {/* Profile */}
        <Section icon={<UserIcon className="h-4 w-4" />} title="Profile" description="This information will appear in your workspace and emails.">
          <form onSubmit={onSaveProfile} className="space-y-4" noValidate>
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-brand">
                {initials}
              </div>
              <div className="text-xs text-muted-foreground">
                <p>Member since {new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
                <p className="font-mono text-[11px]">ID · {user.id}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Full name" error={profileErrors.name}>
                <Input
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => { setName(e.target.value); clearProfileError("name"); }}
                />
              </Field>
              <Field label="Email" error={profileErrors.email}>
                <Input
                  type="email"
                  name="email"
                  autoComplete="email"
                  spellCheck={false}
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearProfileError("email"); }}
                />
              </Field>
            </div>
            {isNewEmail && (
              <Field label="Your password" hint="Needed to change your email, as password resets go there." error={profileErrors.password}>
                <Input
                  type="password"
                  autoComplete="current-password"
                  value={emailPassword}
                  onChange={(e) => { setEmailPassword(e.target.value); clearProfileError("password"); }}
                />
              </Field>
            )}

            <div className="flex justify-end">
              <Button type="submit" disabled={!profileDirty || updateProfile.isPending} className="gap-2">
                {updateProfile.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {updateProfile.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </Section>

        {/* Password */}
        <Section icon={<KeyRound className="h-4 w-4" />} title="Password" description="Use at least 8 characters. Changing it signs you out on your other devices.">
          <form onSubmit={onChangePassword} className="space-y-4" noValidate>
            <Field label="Current password" error={passwordErrors.currentPassword}>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => { setCurrentPassword(e.target.value); clearPasswordError("currentPassword"); }}
                autoComplete="current-password"
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="New password" error={passwordErrors.newPassword}>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); clearPasswordError("newPassword"); }}
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirm new password" error={passwordErrors.confirmPassword}>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); clearPasswordError("confirmPassword"); }}
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={changePassword.isPending} className="gap-2">
                {changePassword.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                {changePassword.isPending ? "Updating…" : "Update password"}
              </Button>
            </div>
          </form>
        </Section>

        {/* Session */}
        <Section icon={<LogOut className="h-4 w-4" />} title="Session" description="End your current session on this device.">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 text-[13px] break-words text-muted-foreground">
              Signed in as <span className="font-mono text-foreground">{user.email}</span>
            </div>
            <Button variant="secondary" onClick={onSignOut} disabled={signOut.isPending} className="gap-2">
              <LogOut className="h-3.5 w-3.5" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </Section>

        {/* Danger zone */}
        <Section icon={<Trash2 className="h-4 w-4" />} title="Delete account" description="Removes your account and everything in it, for good.">
          <DeleteAccount />
        </Section>
      </div>
    </div>
  );
}

function Section({ icon, title, description, children }: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="rounded-lg border border-border bg-panel">
      <div className="flex items-start gap-3 border-b border-border/60 px-5 py-4">
        <div className="mt-0.5 text-muted-foreground" aria-hidden="true">{icon}</div>
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
