import { apiClient } from "./client";
import type { ApiResponse } from "@/types/api.types";
import type {
  AuthSession,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateProfileRequest,
  User,
} from "@/types/auth.types";

export async function signIn(body: SignInRequest): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/sign-in", body);
  return res.data;
}

export async function signUp(body: SignUpRequest): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/sign-up", body);
  return res.data;
}

export async function signOut(): Promise<ApiResponse<{ ok: true }>> {
  const res = await apiClient.post("/auth/sign-out");
  return res.data;
}

export async function getCurrentUser(): Promise<ApiResponse<User>> {
  const res = await apiClient.get("/auth/me");
  return res.data;
}

export async function forgotPassword(
  body: ForgotPasswordRequest,
): Promise<ApiResponse<ForgotPasswordResponse>> {
  const res = await apiClient.post("/auth/forgot-password", body);
  return res.data;
}

export async function resetPassword(
  body: ResetPasswordRequest,
): Promise<ApiResponse<{ ok: true }>> {
  const res = await apiClient.post("/auth/reset-password", body);
  return res.data;
}

export async function updateProfile(body: UpdateProfileRequest): Promise<ApiResponse<User>> {
  const res = await apiClient.patch("/auth/me", body);
  return res.data;
}

export async function changePassword(
  body: ChangePasswordRequest,
): Promise<ApiResponse<{ ok: true }>> {
  const res = await apiClient.post("/auth/change-password", body);
  return res.data;
}

export async function refreshTokens(body: {
  refreshToken: string;
}): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/refresh", body);
  return res.data;
}
