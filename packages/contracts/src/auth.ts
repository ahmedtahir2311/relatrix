import { z } from 'zod';

// Naming used across this package:
//   xxxSchema   the Zod schema; the API validates with it, the web app may too
//   XxxRequest  what a client sends (z.input: fields with defaults are optional)
//   XxxDto      what the API works with after validation (z.output)

export const emailSchema = z.email('Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const nameSchema = z
  .string()
  .min(2, 'Name must be at least 2 characters')
  .max(100, 'Name must be at most 100 characters');

export const signUpSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: passwordSchema,
});
export type SignUpRequest = z.input<typeof signUpSchema>;
export type SignUpDto = z.output<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});
export type SignInRequest = z.input<typeof signInSchema>;
export type SignInDto = z.output<typeof signInSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken is required'),
});
export type RefreshTokenRequest = z.input<typeof refreshTokenSchema>;
export type RefreshTokenDto = z.output<typeof refreshTokenSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordRequest = z.input<typeof forgotPasswordSchema>;
export type ForgotPasswordDto = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: passwordSchema,
});
export type ResetPasswordRequest = z.input<typeof resetPasswordSchema>;
export type ResetPasswordDto = z.output<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});
export type ChangePasswordRequest = z.input<typeof changePasswordSchema>;
export type ChangePasswordDto = z.output<typeof changePasswordSchema>;

/** The token from the link in the confirmation email. */
export const confirmEmailSchema = z.object({
  token: z.string().min(1, 'The link is incomplete').max(2048),
});
export type ConfirmEmailRequest = z.input<typeof confirmEmailSchema>;
export type ConfirmEmailDto = z.output<typeof confirmEmailSchema>;

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required'),
});
export type DeleteAccountRequest = z.input<typeof deleteAccountSchema>;
export type DeleteAccountDto = z.output<typeof deleteAccountSchema>;

export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    /** A server that sends email keeps the old address until the new one is confirmed. */
    email: emailSchema.optional(),
    /** Needed for another email: password resets go there. */
    currentPassword: z.string().optional(),
    // http(s) only: the URL is rendered by other clients, so javascript: and
    // data: URLs must not get in.
    avatarUrl: z
      .url({ protocol: /^https?$/, error: 'Use an http or https URL' })
      .max(2048)
      .optional()
      .nullable(),
  })
  .refine(({ name, email, avatarUrl }) => [name, email, avatarUrl].some((v) => v !== undefined), {
    error: 'At least one field must be provided',
  });
export type UpdateProfileRequest = z.input<typeof updateProfileSchema>;
export type UpdateProfileDto = z.output<typeof updateProfileSchema>;

// ── Responses ────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  /** Until they do, they can't connect or share anything. Never true on a server that sends no email. */
  mustConfirmEmail: boolean;
  /** The address they want to change to, once they open the link sent there. */
  pendingEmail: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  user: User;
  /** Access token, sent as `Authorization: Bearer <token>`. */
  token: string;
  refreshToken: string;
  /** When the access token expires (ISO 8601). */
  expiresAt: string;
}

/** POST /auth/forgot-password. The same message whether or not the account exists. */
export interface ForgotPasswordResponse {
  message: string;
}
