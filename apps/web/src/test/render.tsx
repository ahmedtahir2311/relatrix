import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, renderHook } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{children}</TooltipProvider>
    </QueryClientProvider>
  );
  return { queryClient, wrapper };
}

export function renderUi(ui: ReactElement) {
  const { queryClient, wrapper } = setup();
  return { queryClient, ...render(ui, { wrapper }) };
}

export function renderHookUi<T>(hook: () => T) {
  const { queryClient, wrapper } = setup();
  return { queryClient, ...renderHook(hook, { wrapper }) };
}
