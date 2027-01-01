"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  changePassword,
  confirmEmail,
  deleteAccount,
  forgotPassword,
  getCurrentUser,
  resendConfirmation,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updateProfile,
} from "../api/auth.api";
import { useAuthStore } from "@/stores/auth.store";
import type {
  ChangePasswordRequest,
  ConfirmEmailRequest,
  DeleteAccountRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateProfileRequest,
  User,
} from "@relatrix/contracts";

/** Puts a changed user into the session, so that the header and the rest update at once. */
function keepUser(user: User): void {
  const state = useAuthStore.getState();
  if (state.token && state.refreshToken && state.expiresAt) {
    state.setSession({ user, token: state.token, refreshToken: state.refreshToken, expiresAt: state.expiresAt });
  }
}

export function useSignIn() {
  const setSession = useAuthStore((s) => s.setSession);
  return useMutation({
    mutationFn: (body: SignInRequest) => signIn(body).then((r) => r.data),
    onSuccess: (session) => setSession(session),
  });
}

export function useSignUp() {
  const setSession = useAuthStore((s) => s.setSession);
  return useMutation({
    mutationFn: (body: SignUpRequest) => signUp(body).then((r) => r.data),
    onSuccess: (session) => setSession(session),
  });
}

export function useSignOut() {
  const clearSession = useAuthStore((s) => s.clearSession);
  const qc = useQueryClient();
  return useMutation({
    // Signing out always works on this device. If the API can't be reached, its
    // tokens expire by themselves; keeping the session would lock the user in
    mutationFn: () => signOut().catch(() => undefined),
    networkMode: "always",
    onSuccess: () => {
      clearSession();
      qc.clear();
    },
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: ForgotPasswordRequest) => forgotPassword(body).then((r) => r.data),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (body: ResetPasswordRequest) => resetPassword(body).then((r) => r.data),
  });
}

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (body: UpdateProfileRequest) => updateProfile(body).then((r) => r.data),
    onSuccess: keepUser,
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: ChangePasswordRequest) => changePassword(body).then((r) => r.data),
    // The API ended every session, this one too, and sent a new one back
    onSuccess: (session) => useAuthStore.getState().setSession(session),
  });
}

export function useConfirmEmail() {
  return useMutation({
    mutationFn: async (body: ConfirmEmailRequest) => {
      await confirmEmail(body);
      // The link also opens where nobody is signed in, or someone else is
      if (useAuthStore.getState().token) await getCurrentUser().then((r) => keepUser(r.data)).catch(() => undefined);
    },
  });
}

export function useResendConfirmation() {
  return useMutation({ mutationFn: () => resendConfirmation().then((r) => r.data) });
}

/** While a link waits to be opened, looks each time the tab is shown: it may have been opened on a phone. */
export function useAwaitConfirmation(isWaiting: boolean): void {
  useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const { data } = await getCurrentUser();
      keepUser(data);
      return data;
    },
    enabled: isWaiting,
    staleTime: 0,
    refetchOnWindowFocus: "always",
  });
}

export function useDeleteAccount() {
  const clearSession = useAuthStore((s) => s.clearSession);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: DeleteAccountRequest) => deleteAccount(body),
    onSuccess: () => {
      clearSession();
      qc.clear();
    },
  });
}
