import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useErrorStore } from "@/stores/error.store";
import { useAuthStore } from "@/stores/auth.store";
import { AUTH_STORAGE_KEY } from "@/lib/constants";
import { IS_DEMO } from "@/lib/demo";
import type {
  ApiError,
  ApiResponse,
  AuthSession,
} from "@relatrix/contracts";

/** The demo has no API, so an address that is set for one doesn't count there. */
export const API_BASE_URL = IS_DEMO ? "/api" : process.env.NEXT_PUBLIC_API_URL ?? "/api";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

// ── Request: inject Bearer token ─────────────────────────────────────────────

apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { token?: string };
        if (parsed.token) {
          config.headers.set("Authorization", `Bearer ${parsed.token}`);
        }
      }
    } catch {
      /* ignore */
    }
  }
  return config;
});

// ── Refresh-token rotation state ─────────────────────────────────────────────

let isRefreshing = false;
type QueueItem = { resolve: (token: string) => void; reject: (err: unknown) => void };
let refreshQueue: QueueItem[] = [];

function flushQueue(token: string | null, err: unknown) {
  refreshQueue.forEach((p) => (token ? p.resolve(token) : p.reject(err)));
  refreshQueue = [];
}

function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as { refreshToken?: string }).refreshToken ?? null : null;
  } catch {
    return null;
  }
}

// ── Response: unwrap envelope + 401 retry ────────────────────────────────────

/** Only these answers say that the session is over. Anything else, such as no connection, passes. */
const SESSION_ENDED = [400, 401, 403];

function toApiError(error: unknown): ApiError {
  const { response, code, message } = error as AxiosError<{ error?: ApiError }>;
  return response?.data?.error ?? { code: code ?? "NETWORK_ERROR", message, details: { status: response?.status } };
}

type RetryableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

apiClient.interceptors.response.use(
  (response) => {
    const body = response.data;
    if (body && typeof body === "object" && body.success === true) {
      return response;
    }
    if (body && body.success === false && body.error) {
      return Promise.reject(body.error as ApiError);
    }
    return response;
  },
  async (error: AxiosError<{ success?: boolean; error?: ApiError }>) => {
    const originalRequest = error.config as RetryableConfig | undefined;

    // ── 401 → attempt silent token refresh ───────────────────────────────
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      const storedRefreshToken = getRefreshToken();

      if (storedRefreshToken) {
        if (isRefreshing) {
          // Park until the in-flight refresh resolves, then retry
          return new Promise<string>((resolve, reject) => {
            refreshQueue.push({ resolve, reject });
          }).then((newToken) => {
            originalRequest.headers.set("Authorization", `Bearer ${newToken}`);
            return apiClient(originalRequest);
          });
        }

        isRefreshing = true;
        try {
          // Use raw axios (not apiClient) to avoid re-entering this interceptor
          const res = await axios.post<ApiResponse<AuthSession>>(
            `${API_BASE_URL}/auth/refresh`,
            { refreshToken: storedRefreshToken },
            { headers: { "Content-Type": "application/json" }, timeout: 30_000 },
          );
          const newSession = res.data.data;
          useAuthStore.getState().setSession(newSession);
          flushQueue(newSession.token, null);
          originalRequest.headers.set("Authorization", `Bearer ${newSession.token}`);
          return apiClient(originalRequest);
        } catch (refreshErr) {
          const refreshError = toApiError(refreshErr);
          flushQueue(null, refreshError);
          if (SESSION_ENDED.includes((refreshErr as AxiosError).response?.status ?? 0)) {
            useAuthStore.getState().clearSession();
            if (typeof window !== "undefined") window.location.href = "/sign-in";
          } else if (typeof window !== "undefined") {
            useErrorStore.getState().push({ source: "api", error: refreshError });
          }
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }
    }

    // ── Default error handling ────────────────────────────────────────────
    const apiError = toApiError(error);
    if (typeof window !== "undefined") {
      useErrorStore.getState().push({ source: "api", error: apiError });
    }
    return Promise.reject(apiError);
  },
);

export const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    // For edits that save in the background, where no form shows the failure:
    // set meta.errorTitle on the mutation
    onError: (error, _variables, _context, mutation) => {
      const title = mutation.meta?.errorTitle;
      if (typeof title === "string") toast.error(title, { description: error.message });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        // The interceptor above always rejects with an ApiError, not the
        // Error TanStack Query's default retry signature assumes.
        const code = (error as unknown as ApiError)?.code;
        if (code === "NOT_FOUND" || code === "VALIDATION_ERROR") return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: true,
    },
    mutations: { retry: 0 },
  },
});

export const queryKeys = {
  schemas: () => ["schemas"] as const,
  schema: (id: string) => ["schemas", id] as const,
  schemaVersions: (id: string) => ["schema-versions", id] as const,
  schemaCode: (id: string, format: string, dialect: string) => ["schema-code", id, format, dialect] as const,
  schemaConfigs: (id: string) => ["schemas", id, "configs"] as const,
  generations: () => ["generations"] as const,
  generation: (id: string) => ["generations", id] as const,
  connections: () => ["connections"] as const,
  migrations: () => ["migrations"] as const,
  recipe: (token: string) => ["recipes", token] as const,
  labRuns: () => ["lab-runs"] as const,
  labRun: (id: string) => ["lab-runs", id] as const,
  labInfo: () => ["lab-info"] as const,
  integrations: () => ["integrations"] as const,
  accessKeys: () => ["access-keys"] as const,
  accessLog: (page: number) => ["access-keys", "log", page] as const,
  proposals: (schemaId: string) => ["proposals", schemaId] as const,
};
