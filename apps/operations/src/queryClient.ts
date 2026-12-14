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

/** Each client's refusals: how many so far, and the last one. */
type Refusals = { generation: number; last?: Error };
const refusalsOf = new WeakMap<QueryClient, Refusals>();

/**
 * Called as a query function starts; returns the check for its answer. If a 401 or 403 arrived meanwhile, the check
 * throws that refusal instead of returning the answer, so an answer to a request sent before the refusal never reaches
 * the cache, even when it succeeded (M1-4). A query that starts after the refusal is not affected.
 */
export function refusalCheck(client: QueryClient): <T>(answer: T) => T {
  const started = refusalsOf.get(client)?.generation ?? 0;
  return (answer) => {
    const refusals = refusalsOf.get(client);
    if (refusals?.last && refusals.generation !== started) {
      throw refusals.last;
    }
    return answer;
  };
}

/**
 * Operations' own QueryClient. It lives only in memory, for as long as the Mini App is mounted: nothing is persisted,
 * and nothing is shared with the Shell or other Mini Apps. The Shell mounts it afresh when the session changes.
 *
 * After a 401 or 403 it forgets every event it holds, so no screen shows data the user may no longer see: the screen
 * shows the refusal instead, and data comes back only from a later successful answer. It also aborts every request
 * still in flight, and no answer to a request sent before the refusal is kept (`refusalCheck`) (M1-4). A 5xx or a
 * lost connection keeps the data, marked out of date.
 *
 * On the first 401 it also calls `onUnauthorized` once, so the Shell restarts the login; 401s are never retried, and
 * the screens stop polling after one, so no further login callbacks follow. A 403 does not restart the login.
 *
 * Nothing refreshes when the tab regains focus or the network comes back unless a query opts in: the screens' queries
 * do, under the same rule as their polling (events/queries.ts), so a paused, finished or refused screen stays quiet.
 */
export function createOperationsQueryClient(onUnauthorized: () => void): QueryClient {
  let unauthorizedReported = false;
  const refusals: Refusals = { generation: 0 };
  const queryCache = new QueryCache({
    onError: (error) => {
      // The same refusal thrown again by refusalCheck for a late answer is not a new one.
      if (isRefusal(error) && error !== refusals.last) {
        refusals.generation += 1;
        refusals.last = error;
        forgetEverything(queryCache, error);
        // Aborts every request in flight, keeping the state just set: a cancelled query settles with a cancellation
        // error, so the refusal is set again once every cancellation has settled.
        void client.cancelQueries(undefined, { revert: false }).then(() => {
          forgetEverything(queryCache, error);
        });
      }
      if (isUnauthorized(error) && !unauthorizedReported) {
        unauthorizedReported = true;
        onUnauthorized();
      }
    },
  });
  const client = new QueryClient({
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
  refusalsOf.set(client, refusals);
  return client;
}
