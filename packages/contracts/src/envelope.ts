// Every HTTP response from the API is wrapped in one of these shapes.
// Success: TransformInterceptor. Failure: GlobalExceptionFilter.

export interface PaginationMeta {
  total: number;
  offset: number;
  limit: number;
}

export interface ApiResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: PaginationMeta;
}

export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'EMAIL_NOT_CONFIRMED',
  'NOT_FOUND',
  'NOT_READY',
  'CONFLICT',
  'TOO_MANY_REQUESTS',
  'INTERNAL_SERVER_ERROR',
  'HTTP_ERROR',
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * `code` is a string, not ApiErrorCode, because the web client also builds
 * errors of its own (NETWORK_ERROR, WS_CONNECT_ERROR, ...).
 */
export interface ApiError {
  code: string;
  message: string;
  /** For VALIDATION_ERROR: ValidationErrorDetails. */
  details?: unknown;
}

/** Field name → messages, as produced by z.flattenError(...).fieldErrors. */
export type ValidationErrorDetails = Record<string, string[] | undefined>;

export interface ApiErrorResponse {
  success: false;
  error: ApiError;
}
