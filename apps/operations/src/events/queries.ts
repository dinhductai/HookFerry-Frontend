import {
  ApiRequestError,
  DEFAULT_EVENT_LIMIT,
  getEvent,
  isTransient,
  listEvents,
  type ApiResult,
  type EventDetail,
} from "@hookferry/api-client";
import { useQuery, useQueryClient, type QueryState } from "@tanstack/react-query";
import { refusalCheck } from "../queryClient";
import { isRunFinished } from "./status";

/** Both screens refresh every 2 seconds while there is something to see change (S12 card). */
export const POLL_INTERVAL_MILLIS = 2000;

/** Live data older than three polls is called out of date, even while its request has not failed yet. */
export const STALE_AFTER_MILLIS = 3 * POLL_INTERVAL_MILLIS;

/** An event with no run is checked this many times (about a minute), then left until the user refreshes it. */
export const NO_RUN_POLL_LIMIT = 30;

/** An event's detail holds webhook bodies: it leaves the in-memory cache 30 s after its screen is closed. */
const DETAIL_CACHE_MILLIS = 30_000;

export const eventQueryKeys = {
  all: ["delivery", "events"] as const,
  list: (limit: number, before?: string) =>
    ["delivery", "events", "list", { limit, before }] as const,
  detail: (eventId: string) => ["delivery", "events", "detail", eventId.toLowerCase()] as const,
};

function unwrap<T>(result: ApiResult<T>): T {
  if (!result.ok) {
    throw new ApiRequestError(result.error);
  }
  return result.data;
}

/** Whether a failure would happen again on the next poll: a client error, a redirect or a broken response. */
export function isPermanentFailure(error: unknown): boolean {
  return error instanceof ApiRequestError && !isTransient(error.error);
}

/**
 * Every refresh nobody asked for follows one rule, `live`: the 2-second poll, and the refresh when the tab regains
 * focus or the network comes back. Opening a screen, Refresh and Resume always ask the API.
 */
function automaticRefreshes<T>(live: (state: QueryState<T>) => boolean) {
  const refreshes = (query: { state: QueryState<T> }) => live(query.state);
  return {
    refetchInterval: (query: { state: QueryState<T> }) =>
      refreshes(query) ? POLL_INTERVAL_MILLIS : false,
    refetchOnWindowFocus: refreshes,
    refetchOnReconnect: refreshes,
  };
}

/**
 * One page of events, the newest or those before a cursor, refreshed every 2 seconds, and at once when the tab regains focus or the network comes back,
 * unless paused or after a failure that a retry cannot fix, such as 401 or 403; Refresh still works. Polling also
 * stops while the tab is hidden (TanStack Query's default). One request at a time: a poll never starts while another
 * is in flight, and the request is aborted when the screen closes.
 */
export function useEventList({ paused, before }: { paused: boolean; before?: string | undefined }) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: eventQueryKeys.list(DEFAULT_EVENT_LIMIT, before),
    queryFn: async ({ signal }) => {
      const kept = refusalCheck(queryClient);
      return kept(
        unwrap(
          await listEvents({
            limit: DEFAULT_EVENT_LIMIT,
            signal,
            ...(before === undefined ? {} : { before }),
          }),
        ),
      );
    },
    ...automaticRefreshes((state) => !paused && !isPermanentFailure(state.error)),
  });
}

export type DetailPolling = "polling" | "finished" | "no-run";

/**
 * Whether an event's detail is still worth refreshing:
 * - "polling" while a run is queued or in progress, or while the event has no run yet (at most 30 answers);
 * - "finished" once every run has succeeded or failed: nothing in it changes any more;
 * - "no-run" when the event still has no run after 30 answers.
 */
export function detailPolling(event: EventDetail, answers: number): DetailPolling {
  if (event.runs.length === 0) {
    return answers < NO_RUN_POLL_LIMIT ? "polling" : "no-run";
  }
  return event.runs.every((run) => isRunFinished(run.status)) ? "finished" : "polling";
}

/**
 * One event with its runs and attempts, refreshed every 2 seconds, and when the tab regains focus or the network comes
 * back, only while its delivery is unfinished: a finished event, or one that failed to load, changes only on Refresh.
 * Returns the query and whether it is still polling ("polling", "finished" or "no-run"; undefined before the first
 * answer).
 */
export function useEventDetail(eventId: string) {
  const queryClient = useQueryClient();
  const queryKey = eventQueryKeys.detail(eventId);
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      const kept = refusalCheck(queryClient);
      return kept(unwrap(await getEvent(eventId, { signal })));
    },
    gcTime: DETAIL_CACHE_MILLIS,
    ...automaticRefreshes<EventDetail>(
      ({ data, error, dataUpdateCount }) =>
        data !== undefined &&
        !isPermanentFailure(error) &&
        detailPolling(data, dataUpdateCount) === "polling",
    ),
  });
  // The number of answers so far lives on the cached query, not on the result.
  const answers = queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0;
  const polling = query.data ? detailPolling(query.data, answers) : undefined;
  return { query, polling };
}
