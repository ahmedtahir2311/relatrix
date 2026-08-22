"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, Loader2, LogOut, Save, Trash2, User as UserIcon, XCircle } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChangePassword, useSignOut, useUpdateProfile } from "@/hooks/queries/use-auth";
import { useAuthStore } from "@/stores/auth.store";
import { cn } from "@/lib/utils";

const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ProfileErrors = Partial<Record<"name" | "email", string>>;
type PasswordErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;

export default function AccountSettingsPage(): React.ReactElement {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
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

  const profileDirty = user && (name !== user.name || email !== user.email);
  const initials = user?.name
    ? user.name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
    : "?";

  const clearProfileError = (f: keyof ProfileErrors) =>
    setProfileErrors((p) => { const n = { ...p }; delete n[f]; return n; });
  const clearPasswordError = (f: keyof PasswordErrors) =>
    setPasswordErrors((p) => { const n = { ...p }; delete n[f]; return n; });

  const onSaveProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = profileSchema.safeParse({ name, email });
    if (!result.success) {
      const errs: ProfileErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof ProfileErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setProfileErrors(errs);
      return;
    }
    setProfileErrors({});
    try {
      await updateProfile.mutateAsync(result.data);
      toast.success("Profile updated");
    } catch (err) {
      const message = (err as { message?: string })?.message ?? "Could not update profile";
      const lc = message.toLowerCase();
      if (lc.includes("email")) setProfileErrors({ email: message });
      else if (lc.includes("name")) setProfileErrors({ name: message });
      else toast.error("Could not update profile", { description: message });
    }
  };

  const onChangePassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const result = passwordSchema.safeParse({ currentPassword, newPassword, confirmPassword });
    if (!result.success) {
      const errs: PasswordErrors = {};
      for (const issue of result.error.issues) {
        const f = issue.path[0] as keyof PasswordErrors;
        if (!errs[f]) errs[f] = issue.message;
      }
      setPasswordErrors(errs);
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
      <div className="mx-auto max-w-3xl space-y-8 p-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Account Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your profile, password, and session.</p>
        </div>

        {/* Profile */}
        <Section icon={<UserIcon className="h-4 w-4" />} title="Profile" description="This information will appear in your workspace and emails.">
          <form onSubmit={onSaveProfile} className="space-y-4" noValidate>
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/20 text-base font-semibold text-primary">
                {initials}
              </div>
              <div className="text-xs text-muted-foreground">
                <p>Member since {formatDistanceToNow(new Date(user.createdAt), { addSuffix: true })}</p>
                <p className="font-mono text-[10px]">ID · {user.id}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper label="Full Name" error={profileErrors.name}>
                <Input
                  value={name}
                  onChange={(e) => { setName(e.target.value); clearProfileError("name"); }}
                  className={cn(profileErrors.name && "border-danger/60 focus-visible:ring-danger/40")}
                />
              </FieldWrapper>
              <FieldWrapper label="Email" error={profileErrors.email}>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); clearProfileError("email"); }}
                  className={cn("font-mono", profileErrors.email && "border-danger/60 focus-visible:ring-danger/40")}
                />
              </FieldWrapper>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={!profileDirty || updateProfile.isPending} className="gap-2">
                {updateProfile.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {updateProfile.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </Section>

        {/* Password */}
        <Section icon={<KeyRound className="h-4 w-4" />} title="Password" description="Use at least 8 characters. Sessions on other devices will stay signed in.">
          <form onSubmit={onChangePassword} className="space-y-4" noValidate>
            <FieldWrapper label="Current Password" error={passwordErrors.currentPassword}>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => { setCurrentPassword(e.target.value); clearPasswordError("currentPassword"); }}
                autoComplete="current-password"
                className={cn("font-mono", passwordErrors.currentPassword && "border-danger/60 focus-visible:ring-danger/40")}
              />
            </FieldWrapper>
            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper label="New Password" error={passwordErrors.newPassword}>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => { setNewPassword(e.target.value); clearPasswordError("newPassword"); }}
                  autoComplete="new-password"
                  className={cn("font-mono", passwordErrors.newPassword && "border-danger/60 focus-visible:ring-danger/40")}
                />
              </FieldWrapper>
              <FieldWrapper label="Confirm New Password" error={passwordErrors.confirmPassword}>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => { setConfirmPassword(e.target.value); clearPasswordError("confirmPassword"); }}
                  autoComplete="new-password"
                  className={cn("font-mono", passwordErrors.confirmPassword && "border-danger/60 focus-visible:ring-danger/40")}
                />
              </FieldWrapper>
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
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              Signed in as <span className="font-mono text-foreground">{user.email}</span>
            </div>
            <Button variant="secondary" onClick={onSignOut} disabled={signOut.isPending} className="gap-2">
              <LogOut className="h-3.5 w-3.5" />
              {signOut.isPending ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </Section>

        {/* Danger zone */}
        <Section icon={<AlertTriangle className="h-4 w-4 text-danger" />} title="Danger Zone" description="Irreversible actions. Be sure before proceeding." tone="danger">
          <div className="flex items-center justify-between rounded-md border border-danger/30 bg-danger/5 p-3">
            <div>
              <div className="text-xs font-semibold text-foreground">Delete account</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Permanently delete your account and all associated schemas, connections, and jobs.
              </div>
            </div>
            <Button variant="ghost" className="gap-2 text-danger hover:bg-danger/10 hover:text-danger" disabled title="Coming soon">
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({ icon, title, description, children, tone = "default" }: {
  icon: React.ReactNode; title: string; description: string; children: React.ReactNode; tone?: "default" | "danger";
}): React.ReactElement {
  return (
    <section className={cn("rounded-lg border bg-panel", tone === "danger" ? "border-danger/30" : "border-border")}>
      <div className="flex items-start gap-3 border-b border-border/60 px-5 py-4">
        <div className="mt-0.5 text-muted-foreground">{icon}</div>
        <div>
          <h2 className={cn("text-sm font-semibold", tone === "danger" ? "text-danger" : "text-foreground")}>{title}</h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

function FieldWrapper({ label, error, children }: { label: string; error?: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <Label className={cn("mb-1.5 block text-[10px] font-semibold uppercase tracking-wider", error ? "text-danger" : "text-muted-foreground")}>
        {label}
      </Label>
      {children}
      {error && (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-danger">
          <XCircle className="h-3 w-3 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
