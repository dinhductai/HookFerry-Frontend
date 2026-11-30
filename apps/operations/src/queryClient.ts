import { ApiRequestError, isTransient } from "@hookferry/api-client";
import { QueryCache, QueryClient } from "@tanstack/react-query";

/** A failed request is tried at most twice more, and only when a retry can help: no response, or a 5xx. */
const MAX_RETRIES = 2;

export function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && error.error.kind === "http" && error.error.status === 401
  );
}

/**
 * Operations' own QueryClient. It lives only in memory, for as long as the Mini App is mounted: nothing is persisted,
 * and nothing is shared with the Shell or other Mini Apps.
 *
 * On the first 401 it calls `onUnauthorized` once, so the Shell restarts the login; 401s are never retried, and the
 * screens stop polling after one, so no further login callbacks follow.
 */
export function createOperationsQueryClient(onUnauthorized: () => void): QueryClient {
  let unauthorizedReported = false;
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (isUnauthorized(error) && !unauthorizedReported) {
          unauthorizedReported = true;
          onUnauthorized();
        }
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < MAX_RETRIES &&
          error instanceof ApiRequestError &&
          isTransient(error.error),
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
        staleTime: 0,
        refetchOnWindowFocus: true,
        refetchIntervalInBackground: false,
      },
    },
  });
}
