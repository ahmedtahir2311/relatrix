import type {
  ApiResponse,
  AuthSession,
  ChangePasswordRequest,
  ConfirmEmailRequest,
  DeleteAccountRequest,
  ForgotPasswordRequest,
  ForgotPasswordResponse,
  OkResponse,
  ResetPasswordRequest,
  SignInRequest,
  SignUpRequest,
  UpdateProfileRequest,
  User,
} from "@relatrix/contracts";
import { apiClient } from "@/lib/api-client";

export async function signIn(body: SignInRequest): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/sign-in", body);
  return res.data;
}

export async function signUp(body: SignUpRequest): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/sign-up", body);
  return res.data;
}

export async function signOut(): Promise<ApiResponse<{ ok: true }>> {
  const res = await apiClient.post("/auth/sign-out", undefined, { timeout: 5_000 });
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

export async function confirmEmail(body: ConfirmEmailRequest): Promise<ApiResponse<OkResponse>> {
  const res = await apiClient.post("/auth/confirm-email", body);
  return res.data;
}

export async function resendConfirmation(): Promise<ApiResponse<OkResponse>> {
  const res = await apiClient.post("/auth/confirm-email/resend");
  return res.data;
}

export async function deleteAccount(body: DeleteAccountRequest): Promise<ApiResponse<OkResponse>> {
  // It waits until every generated file is gone
  const res = await apiClient.post("/account/delete", body, { timeout: 120_000 });
  return res.data;
}

export async function updateProfile(body: UpdateProfileRequest): Promise<ApiResponse<User>> {
  const res = await apiClient.patch("/auth/me", body);
  return res.data;
}

/** Ends every session, this one included, and returns a new session for this tab. */
export async function changePassword(
  body: ChangePasswordRequest,
): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/change-password", body);
  return res.data;
}

export async function refreshTokens(body: {
  refreshToken: string;
}): Promise<ApiResponse<AuthSession>> {
  const res = await apiClient.post("/auth/refresh", body);
  return res.data;
}
