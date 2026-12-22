import type { AttemptDetail, RevealedEvent, RunDetail } from "@hookferry/api-client";
import { CopyButton, Icon, StatusBadge, cn, statusToneClasses } from "@hookferry/ui";
import type { ReactNode } from "react";
import { formatDuration, formatPreciseTime, shortId } from "./format";
import { BytesView, Chip, HeaderTable } from "./parts";
import { attemptLook, CANCEL_REASON_LABELS, isRetrying, runLook } from "./status";

/**
 * Every run in the backend's order (newest first), each with its attempts in order. With `revealed` (M1-7), response
 * headers show the unmasked values the operator asked for.
 */
export function DeliveryHistory({
  runs,
  revealed,
}: {
  runs: readonly RunDetail[];
  revealed?: RevealedEvent | undefined;
}) {
  return (
    <section aria-labelledby="delivery-heading" className="flex flex-col gap-3">
      <h2
        id="delivery-heading"
        className="flex flex-wrap items-baseline gap-x-2.5 text-base font-semibold"
      >
        Delivery history
        <small className="text-xs font-normal text-muted-foreground">
          {runs.length === 1 ? "1 run" : `${String(runs.length)} runs`}, newest first · attempts in
          order
        </small>
      </h2>
      {runs.length === 0 ? (
        <p className="rounded-lg border bg-card px-4 py-3 text-sm text-muted-foreground">
          No delivery run is recorded for this event yet.
        </p>
      ) : (
        runs.map((run) => <RunSection key={run.runId} run={run} revealed={revealed} />)
      )}
    </section>
  );
}

function Time({ instant }: { instant: string }) {
  return (
    <time dateTime={instant} className="tabular-nums">
      {formatPreciseTime(instant)}
    </time>
  );
}

function RunSection({ run, revealed }: { run: RunDetail; revealed: RevealedEvent | undefined }) {
  const look = runLook(run);
  const headingId = `run-${run.runId}`;
  return (
    <section aria-labelledby={headingId} className="rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-t-lg border-b bg-subtle px-4 py-2.5">
        <span className="flex items-center gap-1">
          <h3 id={headingId} className="text-sm font-semibold">
            Run <span className="font-mono font-medium">{shortId(run.runId)}</span>
          </h3>
          <CopyButton value={run.runId} label={`run ID ${shortId(run.runId)}`} />
        </span>
        <Chip>{run.kind}</Chip>
        <StatusBadge tone={look.tone} icon={look.icon}>
          {look.label}
        </StatusBadge>
        <p className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
          <span>
            Created <Time instant={run.createdAt} />
          </span>
          <span>
            {run.finishedAt !== null ? (
              <>
                Finished <Time instant={run.finishedAt} />
              </>
            ) : isRetrying(run) && run.nextAttemptAt !== null ? (
              <>
                Next attempt <Time instant={run.nextAttemptAt} />
              </>
            ) : (
              "Not finished"
            )}
          </span>
          <span>
            {run.attemptCount === 1 ? "1 attempt" : `${String(run.attemptCount)} attempts`}
          </span>
        </p>
      </div>
      {run.cancelReason !== null && (
        <p className="border-b px-4 py-3 text-sm">
          {run.attempts.length === 0
            ? "Cancelled before it was sent"
            : "Cancelled before its next attempt"}
          : {CANCEL_REASON_LABELS[run.cancelReason]}.
        </p>
      )}
      {run.attempts.length === 0 ? (
        <p className="px-4 py-3 text-sm text-muted-foreground">
          {run.status === "CANCELLED" ? "No attempt was made." : "No attempt yet."}
        </p>
      ) : (
        <ol className="px-4 pt-3.5 pb-1">
          {run.attempts.map((attempt, index) => (
            <AttemptItem
              key={attempt.attemptNumber}
              attempt={attempt}
              revealedHeaders={
                revealed?.attempts.find(
                  (shown) =>
                    shown.runId === run.runId && shown.attemptNumber === attempt.attemptNumber,
                )?.responseHeaders
              }
              hasNext={index < run.attempts.length - 1}
            />
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * One attempt on the timeline. Its node, badge and words tell the four kinds apart: succeeded (check), failed (cross,
 * or a slashed circle when blocked), interrupted (pause, with a dashed line to the attempt that took over) and in
 * flight (dashed ring, "Not finished"). Nothing missing is filled in: no duration, finish time or outcome is invented.
 */
function AttemptItem({
  attempt,
  revealedHeaders,
  hasNext,
}: {
  attempt: AttemptDetail;
  /** This attempt's response headers, unmasked, once the operator has revealed them. */
  revealedHeaders: AttemptDetail["responseHeaders"] | undefined;
  hasNext: boolean;
}) {
  const look = attemptLook(attempt.outcome);
  const inFlight = attempt.outcome === null;
  const noResponse = attempt.responseHeaders === null && attempt.responseExcerpt === null;
  return (
    <li className="relative grid grid-cols-[24px_1fr] gap-x-3 pb-4">
      {hasNext && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute top-[26px] bottom-0.5 left-[11px] w-0.5",
            attempt.outcome === "INTERRUPTED"
              ? "bg-[repeating-linear-gradient(to_bottom,var(--warning)_0_4px,transparent_4px_8px)] opacity-70"
              : "bg-border",
          )}
        />
      )}
      <span
        aria-hidden="true"
        className={cn("grid size-6 place-items-center rounded-full", statusToneClasses[look.tone])}
      >
        <Icon name={look.icon} className="size-3.5" />
      </span>
      <div className="min-w-0">
        <div className="flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1.5">
          <h4 className="text-sm font-semibold">Attempt {attempt.attemptNumber}</h4>
          <StatusBadge tone={look.tone} icon={look.icon}>
            {look.label}
          </StatusBadge>
          {attempt.statusCode !== null && (
            <span className="font-mono text-[13px] font-medium tabular-nums">
              HTTP {attempt.statusCode}
            </span>
          )}
          {attempt.durationMillis !== null && (
            <span className="text-sm tabular-nums">{formatDuration(attempt.durationMillis)}</span>
          )}
          {attempt.errorDetail !== null && <Chip>{attempt.errorDetail}</Chip>}
        </div>
        <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <Fact label="Started">
            <Time instant={attempt.startedAt} />
          </Fact>
          {attempt.finishedAt === null ? (
            <span>Not finished</span>
          ) : (
            <Fact label="Finished">
              <Time instant={attempt.finishedAt} />
            </Fact>
          )}
          {attempt.durationMillis === null && !inFlight && (
            <Fact label="Duration">not recorded</Fact>
          )}
          {noResponse && <span>{inFlight ? "No response yet" : "No response received"}</span>}
        </p>
        {attempt.responseHeaders !== null && (
          <Disclosure
            summary={
              <>
                <b className="font-medium text-foreground">Response headers</b>
                {attempt.responseHeaders.length === 1
                  ? "1 line"
                  : `${String(attempt.responseHeaders.length)} lines`}{" "}
                · {revealedHeaders ? "revealed: not masked" : "sensitive values masked"}
              </>
            }
          >
            <HeaderTable
              lines={revealedHeaders ?? attempt.responseHeaders}
              caption={`Response headers of attempt ${String(attempt.attemptNumber)}`}
            />
          </Disclosure>
        )}
        {attempt.responseExcerpt !== null && (
          <Disclosure
            summary={
              <>
                <b className="font-medium text-foreground">Response body</b>
                first 16 KiB · not masked
              </>
            }
          >
            <div className="p-2">
              <BytesView
                bytes={attempt.responseExcerpt}
                label={`response body of attempt ${String(attempt.attemptNumber)}`}
              />
            </div>
          </Disclosure>
        )}
      </div>
    </li>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span>
      {label} <b className="font-medium text-foreground">{children}</b>
    </span>
  );
}

/** A native disclosure: keyboard-operable, and its state announced, without any script. */
function Disclosure({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group mt-2 rounded-md border">
      <summary className="flex list-none items-center gap-2 px-2.5 py-1.5 text-xs text-muted-foreground [&::-webkit-details-marker]:hidden">
        <Icon name="chevron-right" className="size-3.5 transition-transform group-open:rotate-90" />
        {summary}
      </summary>
      <div className="border-t">{children}</div>
    </details>
  );
}
