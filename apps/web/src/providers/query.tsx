import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { ApiError } from "@/lib/api-client";

/**
 * A refusal (a 4xx) will not change by asking again; a network or server failure might, a couple
 * of times. A 429 is the server asking to slow down, so it is tried again too, after a wait.
 */
export function retryQuery(failures: number, error: Error) {
  const refused =
    error instanceof ApiError &&
    error.status !== undefined &&
    error.status < 500 &&
    error.status !== 429;
  return !refused && failures < 2;
}

/** Waits 1s, then 2s, up to 10s, between tries. */
export function retryDelay(failures: number) {
  return Math.min(1000 * 2 ** failures, 10_000);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: retryQuery,
      retryDelay,
      // live events keep an open board current; a return to the tab needs no extra request
      refetchOnWindowFocus: false,
    },
  },
});

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
