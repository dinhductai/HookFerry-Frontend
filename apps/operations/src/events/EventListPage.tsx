import type { EventSummary } from "@hookferry/api-client";
import { Button, Icon } from "@hookferry/ui";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { describeError, type ErrorView } from "./errors";
import { EventTable, EventTableSkeleton } from "./EventTable";
import { formatClockTime } from "./format";
import { LiveStatus, type LiveState } from "./LiveStatus";
import { ProblemAlert } from "./ProblemAlert";
import { isPermanentFailure, STALE_AFTER_MILLIS, useEventList } from "./queries";
import { useFocusOnNavigation } from "./useFocusOnNavigation";

/**
 * The Events screen: 50 webhooks a page, newest first, refreshed every 2 seconds. The page's cursor is in the URL, so
 * Back returns to the page before. Each page is a screen of its own: it starts live, and its heading takes the focus.
 */
export function EventListPage() {
  const before = useSearchParams()[0].get("before") ?? undefined;
  return <EventPage key={before ?? ""} before={before} />;
}

function EventPage({ before }: { before: string | undefined }) {
  const [paused, setPaused] = useState(false);
  const events = useEventList({ paused, before });
  const heading = useRef<HTMLHeadingElement>(null);
  useFocusOnNavigation(heading);

  const hasData = events.data !== undefined;
  const refreshFailed = hasData && events.error !== null;
  const stopped = isPermanentFailure(events.error);
  const newEvents = useNewEventsAnnouncement(events.data?.events);

  let live: { state: LiveState; text: string };
  if (refreshFailed) {
    live = { state: "stale", text: stopped ? "not refreshing" : "retrying every 2 s" };
  } else if (stopped) {
    // No list to show and nothing to wait for, such as after a 401 or 403.
    live = { state: "idle", text: "Not refreshing" };
  } else if (paused) {
    live = { state: "paused", text: "Paused" };
  } else {
    live = { state: "live", text: "Live · refreshes every 2 s" };
  }

  return (
    <section aria-labelledby="events-heading" className="flex flex-col gap-4">
      <title>Events · HookFerry</title>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1
            id="events-heading"
            ref={heading}
            tabIndex={-1}
            className="text-xl font-semibold tracking-tight outline-none"
          >
            Events
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Webhooks HookFerry received, newest first, 50 a page.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <LiveStatus
            state={live.state}
            updatedAt={events.dataUpdatedAt}
            staleAfterMillis={STALE_AFTER_MILLIS}
          >
            {live.text}
          </LiveStatus>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              // Resuming refreshes at once, so data that aged while paused is not left on screen until the next poll.
              if (paused) {
                void events.refetch();
              }
              setPaused(!paused);
            }}
          >
            <Icon name={paused ? "play" : "pause"} />
            {paused ? "Resume updates" : "Pause updates"}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void events.refetch()}>
            <Icon name="refresh" />
            Refresh
          </Button>
        </div>
      </div>
      {/* The page's one live region: it speaks when events arrive or a refresh starts failing, never on every poll. */}
      <p role="status" aria-atomic="true" className="sr-only">
        {refreshFailed ? "Couldn't refresh events. The list may be out of date." : newEvents}
      </p>
      {events.isPending ? (
        <EventTableSkeleton />
      ) : !hasData ? (
        <ProblemAlert
          view={describeError(events.error, "events")}
          onRetry={() => void events.refetch()}
        />
      ) : (
        <>
          {refreshFailed && (
            <ProblemAlert
              view={refreshFailureView(
                describeError(events.error, "events"),
                events.dataUpdatedAt,
                stopped,
              )}
              tone="warning"
              role={null}
            />
          )}
          {events.data.events.length === 0 ? (
            before === undefined ? (
              <EmptyEvents />
            ) : (
              <p className="text-sm text-muted-foreground">No older events.</p>
            )
          ) : (
            <EventTable events={events.data.events} />
          )}
        </>
      )}
      <PageLinks before={before} nextCursor={events.data?.nextCursor ?? null} />
    </section>
  );
}

/**
 * A failed refresh beside the data still shown, such as a 5xx or a lost connection: it says how old that data is. A 401
 * or 403 never gets here, because it takes the data away (queryClient.ts).
 */
function refreshFailureView(view: ErrorView, updatedAt: number, stopped: boolean): ErrorView {
  return {
    ...view,
    title: "Couldn't refresh events",
    message: `The list below is from ${formatClockTime(updatedAt)} and may be out of date. ${
      stopped ? "Use Refresh to try again." : "HookFerry keeps trying every 2 seconds."
    } ${view.message}`,
  };
}

/** Links to the newest page, from any other, and to the next, older one. */
function PageLinks({
  before,
  nextCursor,
}: {
  before: string | undefined;
  nextCursor: string | null;
}) {
  if (before === undefined && nextCursor === null) {
    return null;
  }
  return (
    <nav aria-label="Pages of events" className="flex justify-end gap-2">
      {before !== undefined && (
        <Button asChild variant="outline" size="sm">
          <Link to={{ search: "" }}>Newest events</Link>
        </Button>
      )}
      {nextCursor !== null && (
        <Button asChild variant="outline" size="sm">
          <Link to={{ search: `?before=${encodeURIComponent(nextCursor)}` }}>Older events</Link>
        </Button>
      )}
    </nav>
  );
}

function EmptyEvents() {
  return (
    <div className="flex flex-col items-center gap-1 rounded-lg border bg-card px-4 py-10 text-center">
      <Icon name="inbox" className="size-7 text-muted-foreground" />
      <h2 className="mt-2 text-base font-semibold">No events yet</h2>
      <p className="max-w-[52ch] text-sm text-muted-foreground">
        Webhooks appear here, newest first, a moment after Delivery stores them. This page checks
        every 2 seconds.
      </p>
    </div>
  );
}

/**
 * "2 new events at 14:32:09" when the list gains events it did not show before, for the page's status message. The
 * time makes each message different, so a screen reader announces a second arrival of one event too.
 */
function useNewEventsAnnouncement(events: readonly EventSummary[] | undefined): string {
  const seen = useRef<ReadonlySet<string> | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!events) {
      return;
    }
    const previous = seen.current;
    seen.current = new Set(events.map((event) => event.eventId));
    if (previous === null) {
      return;
    }
    const added = events.filter((event) => !previous.has(event.eventId)).length;
    if (added > 0) {
      setMessage(
        `${added === 1 ? "1 new event" : `${String(added)} new events`} at ${formatClockTime(Date.now())}`,
      );
    }
  }, [events]);
  return message;
}
