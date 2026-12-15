import { ApiRequestError, isTransient } from "@hookferry/api-client";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

/*
 * Management's own QueryClient, built on the same rules as Operations' (ADR 0003 and M1-4): apps cannot import each
 * other, so the rules are repeated here rather than shared. Keep the two in step.
 */

/** A failed read is tried at most twice more, and only when a retry can help: no response, or a 5xx. */
const MAX_RETRIES = 2;

export function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && error.error.kind === "http" && error.error.status === 401
  );
}

/** A 401 or a 403: the user may no longer see what Management has loaded. */
export function isRefusal(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.error.kind === "http" &&
    (error.error.status === 401 || error.error.status === 403)
  );
}

/**
 * Forgets every project and endpoint Management holds, ingest tokens included. A query a screen shows loses its data
 * and shows the refusal in its place; every other query is removed, so going back to its screen asks the API again.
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
 * the cache, even when it succeeded (M1-4).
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
 * Management's own QueryClient. It lives only in memory, for as long as the Mini App is mounted, and is shared with
 * nobody. The Shell mounts it afresh when the session changes.
 *
 * A 401 or 403, from a read or from a change, makes it forget everything it holds and abort every request in flight;
 * no answer to a request sent before the refusal is kept. On the first 401 it also calls `onUnauthorized` once, so the
 * Shell restarts the login. Changes are never retried: a change whose answer was lost may have been applied, and the
 * version it sent makes a repeat fail with 412 anyway.
 */
export function createManagementQueryClient(onUnauthorized: () => void): QueryClient {
  let unauthorizedReported = false;
  const refusals: Refusals = { generation: 0 };
  const onRefusal = (error: unknown) => {
    if (isRefusal(error) && error !== refusals.last) {
      refusals.generation += 1;
      refusals.last = error as Error;
      forgetEverything(queryCache, error as Error);
      void client.cancelQueries(undefined, { revert: false }).then(() => {
        forgetEverything(queryCache, error as Error);
      });
    }
    if (isUnauthorized(error) && !unauthorizedReported) {
      unauthorizedReported = true;
      onUnauthorized();
    }
  };
  const queryCache = new QueryCache({ onError: onRefusal });
  const mutationCache = new MutationCache({ onError: onRefusal });
  const client = new QueryClient({
    queryCache,
    mutationCache,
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
      },
      mutations: { retry: false },
    },
  });
  refusalsOf.set(client, refusals);
  return client;
}
