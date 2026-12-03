import { ApiRequestError, isTransient } from "@hookferry/api-client";
import { QueryCache, QueryClient } from "@tanstack/react-query";

/** A failed request is tried at most twice more, and only when a retry can help: no response, or a 5xx. */
const MAX_RETRIES = 2;

export function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && error.error.kind === "http" && error.error.status === 401
  );
}

/** A 401 or a 403: the user may no longer see what Operations has loaded. */
function isRefusal(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.error.kind === "http" &&
    (error.error.status === 401 || error.error.status === 403)
  );
}

/**
 * Forgets every webhook event Operations holds. A query a screen shows loses its data and shows the refusal in its
 * place; it keeps that error, so nothing refreshes it by itself. Every other query is removed, so going back to its
 * screen asks the API again and shows a loading state, never the old data.
 *
 * `Query.setState` is TanStack Query's public way to set a query's state; `setQueryData` cannot clear data, and
 * removing a query a screen shows would make that screen fetch it again at once.
 */
function forgetEverything(queryCache: QueryCache, refusal: Error) {
  for (const query of queryCache.findAll()) {
    if (query.getObserversCount() > 0) {
      query.setState({ data: undefined, dataUpdatedAt: 0, error: refusal, status: "error" });
    } else {
      queryCache.remove(query);
    }
  }
}

/**
 * Operations' own QueryClient. It lives only in memory, for as long as the Mini App is mounted: nothing is persisted,
 * and nothing is shared with the Shell or other Mini Apps.
 *
 * After a 401 or 403 it forgets every event it holds, so no screen shows data the user may no longer see: the screen
 * shows the refusal instead, and data comes back only from a later successful answer. A 5xx or a lost connection
 * keeps the data, marked out of date.
 *
 * On the first 401 it also calls `onUnauthorized` once, so the Shell restarts the login; 401s are never retried, and
 * the screens stop polling after one, so no further login callbacks follow. A 403 does not restart the login.
 *
 * Nothing refreshes when the tab regains focus or the network comes back unless a query opts in: the screens' queries
 * do, under the same rule as their polling (events/queries.ts), so a paused, finished or refused screen stays quiet.
 */
export function createOperationsQueryClient(onUnauthorized: () => void): QueryClient {
  let unauthorizedReported = false;
  const queryCache = new QueryCache({
    onError: (error) => {
      if (isRefusal(error)) {
        forgetEverything(queryCache, error);
      }
      if (isUnauthorized(error) && !unauthorizedReported) {
        unauthorizedReported = true;
        onUnauthorized();
      }
    },
  });
  return new QueryClient({
    queryCache,
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          failureCount < MAX_RETRIES &&
          error instanceof ApiRequestError &&
          isTransient(error.error),
        retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
        staleTime: 0,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        refetchIntervalInBackground: false,
      },
    },
  });
}
