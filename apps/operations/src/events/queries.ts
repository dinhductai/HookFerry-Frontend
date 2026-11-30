import {
  ApiRequestError,
  DEFAULT_EVENT_LIMIT,
  getEvent,
  isTransient,
  listEvents,
  type ApiResult,
  type EventDetail,
} from "@hookferry/api-client";
import { useQuery } from "@tanstack/react-query";
import { isRunFinished } from "./status";

/** Both screens refresh every 2 seconds while there is something to see change (S12 card). */
export const POLL_INTERVAL_MILLIS = 2000;

/** An event with no run is checked this many times (about a minute), then left until the user refreshes it. */
export const NO_RUN_POLL_LIMIT = 30;

/** An event's detail holds webhook bodies: it leaves the in-memory cache 30 s after its screen is closed. */
const DETAIL_CACHE_MILLIS = 30_000;

export const eventQueryKeys = {
  all: ["delivery", "events"] as const,
  list: (limit: number) => ["delivery", "events", "list", { limit }] as const,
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
 * The newest events, refreshed every 2 seconds unless paused. Polling stops by itself while the tab is hidden
 * (TanStack Query's default) and after a failure that a retry cannot fix, such as 401 or 403; Refresh still works.
 * One request at a time: a poll never starts while another is in flight, and the request is aborted when the screen
 * closes.
 */
export function useEventList({ paused }: { paused: boolean }) {
  return useQuery({
    queryKey: eventQueryKeys.list(DEFAULT_EVENT_LIMIT),
    queryFn: async ({ signal }) => unwrap(await listEvents({ limit: DEFAULT_EVENT_LIMIT, signal })),
    refetchInterval: (query) =>
      paused || isPermanentFailure(query.state.error) ? false : POLL_INTERVAL_MILLIS,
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

/** One event with its runs and attempts, refreshed every 2 seconds while its delivery is unfinished. */
export function useEventDetail(eventId: string) {
  return useQuery({
    queryKey: eventQueryKeys.detail(eventId),
    queryFn: async ({ signal }) => unwrap(await getEvent(eventId, { signal })),
    gcTime: DETAIL_CACHE_MILLIS,
    refetchInterval: (query) => {
      const { data, error, dataUpdateCount } = query.state;
      if (!data || isPermanentFailure(error)) {
        return false;
      }
      return detailPolling(data, dataUpdateCount) === "polling" ? POLL_INTERVAL_MILLIS : false;
    },
  });
}
