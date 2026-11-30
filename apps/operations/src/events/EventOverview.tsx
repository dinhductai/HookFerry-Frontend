import type { EventDetail } from "@hookferry/api-client";
import { CopyButton, StatusBadge, cn } from "@hookferry/ui";
import type { ReactNode } from "react";
import { formatByteCount, formatBytes, formatDuration, formatFullTime, shortId } from "./format";
import { attemptLook, latestRunOf, runLook } from "./status";

/** The event's facts as a description list: three, two or one columns as space allows. */
export function EventOverview({ event }: { event: EventDetail }) {
  const latest = latestRunOf(event);
  const lastAttempt = latest?.attempts.at(-1);
  const look = runLook(latest?.status);
  const attemptTotal = event.runs.reduce((total, run) => total + run.attemptCount, 0);
  return (
    <section aria-labelledby="overview-heading" className="rounded-lg border bg-card">
      <h2 id="overview-heading" className="sr-only">
        Overview
      </h2>
      <dl
        className={cn(
          "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>div:not(:last-child)]:border-b",
          // Inner lines only: the panel draws the outer edge, and the last cell (the full-width SHA-256) has none.
          "sm:max-lg:[&>div:nth-child(odd):not(:last-child)]:border-r lg:[&>div:not(:nth-child(3n)):not(:last-child)]:border-r",
        )}
      >
        <Field label="Event ID">
          <Mono>{event.eventId}</Mono>
          <CopyButton value={event.eventId} label="event ID" />
        </Field>
        <Field label="Endpoint">
          {event.endpointName ?? <span className="text-muted-foreground italic">Name unknown</span>}
          <span className="font-mono text-xs text-muted-foreground">
            {shortId(event.endpointId)}
          </span>
          <CopyButton value={event.endpointId} label="endpoint ID" />
        </Field>
        <Field label="Received" stacked>
          <time dateTime={event.receivedAt} className="tabular-nums">
            {formatFullTime(event.receivedAt)} (local)
          </time>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {event.receivedAt}
          </span>
        </Field>
        <Field label="Correlation ID">
          <Mono>{event.correlationId}</Mono>
          <CopyButton value={event.correlationId} label="correlation ID" />
        </Field>
        <Field label="Source IP">
          {event.sourceIp === null ? (
            <span className="text-muted-foreground">Unknown</span>
          ) : (
            <Mono>{event.sourceIp}</Mono>
          )}
        </Field>
        <Field label="Content type">
          {event.contentType === null ? (
            <span className="text-muted-foreground">None sent</span>
          ) : (
            <Mono>{event.contentType}</Mono>
          )}
        </Field>
        <Field label="Body size">
          <span className="tabular-nums">{formatByteCount(event.body.size)}</span>
          {event.body.size >= 1024 && (
            <span className="text-xs text-muted-foreground">({formatBytes(event.body.size)})</span>
          )}
        </Field>
        <Field label="Delivery">
          <StatusBadge tone={look.tone} icon={look.icon}>
            {look.label}
          </StatusBadge>
          <span className="text-xs text-muted-foreground">
            {event.runs.length === 1 ? "1 run" : `${String(event.runs.length)} runs`} ·{" "}
            {attemptTotal === 1 ? "1 attempt" : `${String(attemptTotal)} attempts`}
          </span>
        </Field>
        <Field label="Latest response">
          {lastAttempt === undefined ? (
            <span className="text-muted-foreground">No attempt yet</span>
          ) : (
            <>
              {lastAttempt.statusCode !== null ? (
                <span className="font-mono text-[13px] font-medium">
                  HTTP {lastAttempt.statusCode}
                </span>
              ) : (
                <span>{attemptLook(lastAttempt.outcome).label}</span>
              )}
              <span className="text-xs text-muted-foreground tabular-nums">
                attempt {lastAttempt.attemptNumber}
                {lastAttempt.durationMillis !== null &&
                  ` · ${formatDuration(lastAttempt.durationMillis)}`}
              </span>
            </>
          )}
        </Field>
        <Field label="Body SHA-256" wide>
          <Mono>{event.bodySha256}</Mono>
          <CopyButton value={event.bodySha256} label="SHA-256" />
        </Field>
      </dl>
    </section>
  );
}

function Mono({ children }: { children: ReactNode }) {
  return <span className="min-w-0 font-mono text-[13px] [overflow-wrap:anywhere]">{children}</span>;
}

function Field({
  label,
  children,
  stacked = false,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  stacked?: boolean;
  wide?: boolean;
}) {
  return (
    <div className={cn("min-w-0 px-4 py-3", wide && "col-span-full")}>
      <dt className="mb-1 text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("flex min-w-0 gap-1.5", stacked ? "flex-col" : "flex-wrap items-center")}>
        {children}
      </dd>
    </div>
  );
}
