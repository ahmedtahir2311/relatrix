"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  changePassword,
  forgotPassword,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updateProfile,
} from "../api/auth.api";
import { useAuthStore } from "@/stores/auth.store";
import type {
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateProfileRequest,
  User,
} from "@relatrix/contracts";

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
    onSuccess: (user: User) => {
      // Merge updated user into the session so the header etc. update live.
      const state = useAuthStore.getState();
      if (state.token && state.refreshToken && state.expiresAt) {
        state.setSession({
          user,
          token: state.token,
          refreshToken: state.refreshToken,
          expiresAt: state.expiresAt,
        });
      }
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (body: ChangePasswordRequest) => changePassword(body).then((r) => r.data),
    // The API ended every session, this one too, and sent a new one back
    onSuccess: (session) => useAuthStore.getState().setSession(session),
  });
}
