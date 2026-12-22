import type { EventSummary } from "@hookferry/api-client";
import {
  CopyButton,
  Skeleton,
  StatusBadge,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from "@hookferry/ui";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { formatBytes, formatDuration, formatListTime, shortId } from "./format";
import { lastResponse, runLook } from "./status";

/*
 * Columns hide by priority as the screen narrows; everything stays on the event's own page. Status, Event and Received
 * are always shown.
 */
const columns = {
  status: "",
  event: "",
  endpoint: "hidden sm:table-cell",
  received: "",
  contentType: "hidden xl:table-cell",
  size: "hidden lg:table-cell text-right",
  attempts: "hidden lg:table-cell text-right",
  lastResponse: "hidden md:table-cell",
  latency: "hidden lg:table-cell text-right",
} as const;

const headClass = "h-9 bg-subtle px-2 text-xs font-medium text-muted-foreground sm:px-3";
const cellClass = "h-10 px-2 sm:px-3";

function EventTableHeader() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead scope="col" className={headClass}>
          Status
        </TableHead>
        <TableHead scope="col" className={headClass}>
          Event
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.endpoint)}>
          Endpoint
        </TableHead>
        <TableHead scope="col" className={headClass}>
          Received
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.contentType)}>
          Content type
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.size)}>
          Size
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.attempts)}>
          Attempts
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.lastResponse)}>
          Last response
        </TableHead>
        <TableHead scope="col" className={cn(headClass, columns.latency)}>
          Latency
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return <div className="overflow-hidden rounded-lg border bg-card">{children}</div>;
}

/** One page of events in the backend's order (newest first); each row opens its event. */
export function EventTable({ events }: { events: readonly EventSummary[] }) {
  return (
    <Frame>
      <Table>
        <TableCaption className="sr-only">Latest webhook events, newest first</TableCaption>
        <EventTableHeader />
        <TableBody>
          {events.map((event) => (
            <EventRow key={event.eventId} event={event} />
          ))}
        </TableBody>
      </Table>
      <p className="flex flex-wrap justify-between gap-2 border-t px-3 py-2.5 text-xs text-muted-foreground">
        <span>
          {events.length === 1 ? "1 event shown" : `${String(events.length)} events shown`}
        </span>
        <span>Generic webhooks have no event type or delivery ID to show.</span>
      </p>
    </Frame>
  );
}

function EventRow({ event }: { event: EventSummary }) {
  const run = event.latestRun;
  const look = runLook(run?.status);
  const response = lastResponse(run?.lastAttempt);
  const latency = run?.lastAttempt?.durationMillis ?? null;
  return (
    // relative: the event link's ::after covers the row, so the whole row opens the event with one tab stop.
    <TableRow className="relative hover:bg-subtle">
      <TableCell className={cellClass}>
        <StatusBadge tone={look.tone} icon={look.icon}>
          {look.label}
        </StatusBadge>
      </TableCell>
      <TableCell className={cellClass}>
        <span className="inline-flex items-center gap-1">
          <Link
            to={`events/${event.eventId}`}
            className="font-mono text-[13px] font-medium underline-offset-[3px] after:absolute after:inset-0 hover:underline"
          >
            {shortId(event.eventId)}
            <span className="sr-only">{event.eventId.slice(8)}</span>
          </Link>
          <CopyButton
            value={event.eventId}
            label={`event ID ${shortId(event.eventId)}`}
            className="z-10"
          />
        </span>
      </TableCell>
      <TableCell className={cn(cellClass, columns.endpoint)}>
        {event.endpointName !== null ? (
          <span
            className="inline-block max-w-[240px] truncate align-middle"
            title={event.endpointName}
          >
            {event.endpointName}
          </span>
        ) : (
          <span className="text-muted-foreground italic">
            Name unknown · <span className="font-mono not-italic">{shortId(event.endpointId)}</span>
          </span>
        )}
      </TableCell>
      <TableCell className={cn(cellClass, "tabular-nums")}>
        <time dateTime={event.receivedAt}>{formatListTime(event.receivedAt)}</time>
      </TableCell>
      <TableCell
        className={cn(
          cellClass,
          columns.contentType,
          "font-mono text-[13px] text-muted-foreground",
        )}
      >
        {event.contentType ?? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">None</span>
          </>
        )}
      </TableCell>
      <TableCell className={cn(cellClass, columns.size, "tabular-nums")}>
        {formatBytes(event.bodySize)}
      </TableCell>
      <TableCell className={cn(cellClass, columns.attempts, "tabular-nums")}>
        {run ? (
          run.attemptCount
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">No run</span>
          </>
        )}
      </TableCell>
      <TableCell
        className={cn(
          cellClass,
          columns.lastResponse,
          response.isStatusCode
            ? "font-mono text-[13px] font-medium tabular-nums"
            : "text-muted-foreground",
        )}
      >
        {response.description ? (
          <>
            <span aria-hidden="true">{response.text}</span>
            <span className="sr-only">{response.description}</span>
          </>
        ) : (
          response.text
        )}
      </TableCell>
      <TableCell className={cn(cellClass, columns.latency, "tabular-nums")}>
        {latency === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">Not measured</span>
          </>
        ) : (
          formatDuration(latency)
        )}
      </TableCell>
    </TableRow>
  );
}

const SKELETON_ROWS = 6;

/** The table's shape while the first list loads, so nothing jumps when it arrives. */
export function EventTableSkeleton() {
  return (
    <Frame>
      <Table aria-busy="true">
        <TableCaption className="sr-only">Loading events</TableCaption>
        <EventTableHeader />
        <TableBody>
          {Array.from({ length: SKELETON_ROWS }, (_, row) => (
            <TableRow key={row} className="hover:bg-transparent">
              <TableCell className={cellClass}>
                <Skeleton className="h-[22px] w-20" />
              </TableCell>
              <TableCell className={cellClass}>
                <Skeleton className="h-2.5 w-16" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.endpoint)}>
                <Skeleton className="h-2.5 w-24" />
              </TableCell>
              <TableCell className={cellClass}>
                <Skeleton className="h-2.5 w-28" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.contentType)}>
                <Skeleton className="h-2.5 w-28" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.size)}>
                <Skeleton className="h-2.5 w-12" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.attempts)}>
                <Skeleton className="h-2.5 w-4" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.lastResponse)}>
                <Skeleton className="h-2.5 w-10" />
              </TableCell>
              <TableCell className={cn(cellClass, columns.latency)}>
                <Skeleton className="h-2.5 w-10" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Frame>
  );
}
