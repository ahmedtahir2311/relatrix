export interface ApiResponse<T> {
  success: true;
  message: string;
  data: T;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: {
    total: number;
    offset: number;
    limit: number;
  };
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiError {
  code: string;
  message?: string;
  details?: Record<string, unknown> | FieldError[];
}
