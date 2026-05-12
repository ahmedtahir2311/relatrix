"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, Loader2, LogOut, Save, Trash2, User as UserIcon } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChangePassword, useSignOut, useUpdateProfile } from "@/hooks/queries/use-auth";
import { useAuthStore } from "@/stores/auth.store";

export default function AccountSettingsPage(): React.ReactElement {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const updateProfile = useUpdateProfile();
  const changePassword = useChangePassword();
  const signOut = useSignOut();

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  const profileDirty = user && (name !== user.name || email !== user.email);

  const initials = user?.name
    ? user.name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase()
    : "?";

  const onSaveProfile = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!user) return;
    try {
      await updateProfile.mutateAsync({ name, email });
      toast.success("Profile updated");
    } catch (err) {
      toast.error("Could not update profile", {
        description: String((err as { message?: string })?.message ?? err),
      });
    }
  };

  const onChangePassword = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }
    try {
      await changePassword.mutateAsync({ currentPassword, newPassword });
      toast.success("Password changed");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error("Could not change password", {
        description: String((err as { message?: string })?.message ?? err),
      });
    }
  };

  const onSignOut = async (): Promise<void> => {
    try {
      await signOut.mutateAsync();
    } finally {
      router.replace("/sign-in");
    }
  };

  if (!user) return <div />;

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-8 p-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Account Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your profile, password, and session.
          </p>
        </div>

        {/* Profile card */}
        <Section
          icon={<UserIcon className="h-4 w-4" />}
          title="Profile"
          description="This information will appear in your workspace and emails."
        >
          <form onSubmit={onSaveProfile} className="space-y-4">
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
              <Field label="Full Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="font-mono"
                />
              </Field>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={!profileDirty || updateProfile.isPending}
                className="gap-2"
              >
                {updateProfile.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                {updateProfile.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </Section>

        {/* Password card */}
        <Section
          icon={<KeyRound className="h-4 w-4" />}
          title="Password"
          description="Use at least 8 characters. Sessions on other devices will stay signed in."
        >
          <form onSubmit={onChangePassword} className="space-y-4">
            <Field label="Current Password">
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="font-mono"
                autoComplete="current-password"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="New Password">
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  minLength={8}
                  className="font-mono"
                  autoComplete="new-password"
                />
              </Field>
              <Field label="Confirm New Password">
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  className="font-mono"
                  autoComplete="new-password"
                />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" disabled={changePassword.isPending} className="gap-2">
                {changePassword.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <KeyRound className="h-3.5 w-3.5" />
                )}
                {changePassword.isPending ? "Updating…" : "Update password"}
              </Button>
            </div>
          </form>
        </Section>

        {/* Session card */}
        <Section
          icon={<LogOut className="h-4 w-4" />}
          title="Session"
          description="End your current session on this device."
        >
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
        <Section
          icon={<AlertTriangle className="h-4 w-4 text-danger" />}
          title="Danger Zone"
          description="Irreversible actions. Be sure before proceeding."
          tone="danger"
        >
          <div className="flex items-center justify-between rounded-md border border-danger/30 bg-danger/5 p-3">
            <div>
              <div className="text-xs font-semibold text-foreground">Delete account</div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Permanently delete your account and all associated schemas, connections, and jobs.
              </div>
            </div>
            <Button
              variant="ghost"
              className="gap-2 text-danger hover:bg-danger/10 hover:text-danger"
              disabled
              title="Coming soon"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Section({
  icon,
  title,
  description,
  children,
  tone = "default",
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  tone?: "default" | "danger";
}): React.ReactElement {
  return (
    <section
      className={`rounded-lg border bg-panel ${
        tone === "danger" ? "border-danger/30" : "border-border"
      }`}
    >
      <div className="flex items-start gap-3 border-b border-border/60 px-5 py-4">
        <div className="mt-0.5 text-muted-foreground">{icon}</div>
        <div>
          <h2 className={`text-sm font-semibold ${tone === "danger" ? "text-danger" : "text-foreground"}`}>
            {title}
          </h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>
        </div>
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }): React.ReactElement {
  return (
    <div>
      <Label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}
