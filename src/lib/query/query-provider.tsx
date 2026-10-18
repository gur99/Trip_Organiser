"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

/**
 * Client-side server state (D11, D37). One cache per signed-in app shell: it is
 * created when the shell mounts and dropped when the user leaves it (sign-out),
 * so nothing cached survives into another session.
 *
 * Correctness never depends on Realtime (D41): queries also refetch when the window
 * regains focus and when the browser comes back online.
 */
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: true,
            refetchOnReconnect: true,
            retry: 1,
          },
          // Changes are never retried automatically (they are not all idempotent).
          mutations: { retry: false },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
