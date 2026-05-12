import axios, { AxiosError } from "axios";
import { QueryClient } from "@tanstack/react-query";
import type { ApiError } from "@/types/api.types";
import { useErrorStore } from "@/stores/error.store";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "/api";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

apiClient.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem("reelatrix.auth");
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
  (error: AxiosError<{ success?: boolean; error?: ApiError }>) => {
    const apiError: ApiError = error.response?.data?.error ?? {
      code: error.code ?? "NETWORK_ERROR",
      message: error.message,
      details: { status: error.response?.status },
    };
    if (typeof window !== "undefined") {
      useErrorStore.getState().push({ source: "api", error: apiError });
    }
    return Promise.reject(apiError);
  },
);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: (failureCount, error) => {
        const code = (error as ApiError)?.code;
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
  schemaConfigs: (id: string) => ["schemas", id, "configs"] as const,
  generations: () => ["generations"] as const,
  generation: (id: string) => ["generations", id] as const,
  connections: () => ["connections"] as const,
};
