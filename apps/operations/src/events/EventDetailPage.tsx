import { isEventId } from "@hookferry/api-client";
import { Alert, Button, CopyButton, Icon, Skeleton, StatusBadge } from "@hookferry/ui";
import { useRef } from "react";
import { Link, useParams } from "react-router";
import { DeliveryHistory } from "./DeliveryHistory";
import { describeError, type ErrorView } from "./errors";
import { EventOverview } from "./EventOverview";
import { formatClockTime, formatFullTime, shortId } from "./format";
import { LiveStatus } from "./LiveStatus";
import { ProblemAlert } from "./ProblemAlert";
import { isPermanentFailure, STALE_AFTER_MILLIS, useEventDetail } from "./queries";
import { RequestSection } from "./RequestSection";
import { useReveal } from "./reveal";
import { latestRunOf, runLook } from "./status";
import { useFocusOnNavigation } from "./useFocusOnNavigation";

/**
 * The event screen at events/:eventId. A new ID mounts a new screen (the key), so nothing from the previous event,
 * neither its data nor local state such as an expanded section, is ever shown under another ID.
 */
export function EventDetailPage() {
  const { eventId = "" } = useParams();
  if (!isEventId(eventId)) {
    return <InvalidEventId />;
  }
  return <EventDetailView key={eventId.toLowerCase()} eventId={eventId} />;
}

function BackLink() {
  return (
    <Link
      to=".."
      className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <Icon name="arrow-left" className="size-3.5" />
      Events
    </Link>
  );
}

function EventDetailView({ eventId }: { eventId: string }) {
  const { query: event, polling } = useEventDetail(eventId);
  const reveal = useReveal(eventId);
  const revealed = reveal.state.status === "revealed" ? reveal.state.values : undefined;
  const heading = useRef<HTMLHeadingElement>(null);
  useFocusOnNavigation(heading);

  const data = event.data;
  const refreshFailed = data !== undefined && event.error !== null;
  const look = data ? runLook(latestRunOf(data)?.status) : undefined;

  return (
    <section aria-labelledby="event-heading" className="flex flex-col gap-6">
      <title>{`Event ${shortId(eventId)} · HookFerry`}</title>
      <div className="flex flex-col gap-2.5">
        <BackLink />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h1
                id="event-heading"
                ref={heading}
                tabIndex={-1}
                className="text-xl font-semibold tracking-tight outline-none"
              >
                Event{" "}
                <span className="font-mono text-[17px] font-medium [overflow-wrap:anywhere]">
                  {eventId}
                </span>
              </h1>
              <CopyButton value={eventId} label="event ID" />
              {look && (
                <StatusBadge tone={look.tone} icon={look.icon}>
                  {look.label}
                </StatusBadge>
              )}
            </div>
            {data && (
              <p className="text-sm text-muted-foreground">
                Received{" "}
                <time dateTime={data.receivedAt} className="tabular-nums">
                  {formatFullTime(data.receivedAt)}
                </time>
                {data.endpointName !== null && (
                  <>
                    {" "}
                    by <b className="font-medium text-foreground">{data.endpointName}</b>
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {data && (
              <LiveStatus
                state={refreshFailed ? "stale" : polling === "polling" ? "live" : "idle"}
                updatedAt={event.dataUpdatedAt}
                staleAfterMillis={STALE_AFTER_MILLIS}
              >
                {refreshFailed
                  ? isPermanentFailure(event.error)
                    ? "not refreshing"
                    : "retrying every 2 s"
                  : polling === "polling"
                    ? "Delivery unfinished · refreshing every 2 s"
                    : polling === "finished"
                      ? "Delivery finished · not refreshing"
                      : "No delivery run recorded yet · not refreshing"}
              </LiveStatus>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => void event.refetch()}>
              <Icon name="refresh" />
              Refresh
            </Button>
          </div>
        </div>
      </div>
      {/* The page's one live region: it speaks when the delivery state changes or a refresh starts failing. */}
      <p role="status" aria-atomic="true" className="sr-only">
        {refreshFailed
          ? "Couldn't refresh this event. It may be out of date."
          : look
            ? `Delivery ${look.label.toLowerCase()}`
            : ""}
      </p>
      {event.isPending ? (
        <DetailSkeleton />
      ) : data === undefined ? (
        <ProblemAlert
          view={describeError(event.error, "event")}
          onRetry={() => void event.refetch()}
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="..">Back to events</Link>
            </Button>
          }
        />
      ) : (
        <>
          {refreshFailed && (
            <ProblemAlert
              view={refreshFailureView(describeError(event.error, "event"), event.dataUpdatedAt)}
              tone="warning"
              role={null}
            />
          )}
          <EventOverview event={data} />
          <DeliveryHistory runs={data.runs} revealed={revealed} />
          <RequestSection
            event={data}
            reveal={reveal.state}
            onReveal={() => void reveal.reveal()}
            onHide={reveal.hide}
          />
        </>
      )}
    </section>
  );
}

/**
 * A failed refresh beside the event still shown, such as a 5xx or a lost connection: it says how old the event is. A 401
 * or 403 never gets here, because it takes the event away (queryClient.ts).
 */
function refreshFailureView(view: ErrorView, updatedAt: number): ErrorView {
  return {
    ...view,
    title: "Couldn't refresh this event",
    message: `What you see is from ${formatClockTime(updatedAt)} and may be out of date. ${view.message}`,
  };
}

function InvalidEventId() {
  return (
    <section aria-labelledby="event-heading" className="flex flex-col gap-4">
      <title>Invalid event ID · HookFerry</title>
      <BackLink />
      <h1 id="event-heading" className="sr-only">
        Event
      </h1>
      <Alert
        tone="neutral"
        icon="warning"
        title="This isn't a valid event ID"
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="..">Back to events</Link>
          </Button>
        }
      >
        <p>Event IDs are UUIDs, such as 3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f.</p>
      </Alert>
    </section>
  );
}

/** The detail's shape while it loads: the overview grid and one run. */
function DetailSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <p className="sr-only">Loading the event</p>
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 9 }, (_, index) => (
          <div key={index} className="flex flex-col gap-2 bg-card px-4 py-3">
            <Skeleton className="h-2.5 w-16" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-3 w-72" />
        <Skeleton className="h-3 w-64" />
      </div>
    </div>
  );
}
