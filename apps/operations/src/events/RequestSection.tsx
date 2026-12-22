import type { EventDetail } from "@hookferry/api-client";
import { Button, Icon } from "@hookferry/ui";
import type { ReactNode } from "react";
import { describeError } from "./errors";
import { BytesView, HeaderTable } from "./parts";
import { ProblemAlert } from "./ProblemAlert";
import type { RevealState } from "./reveal";

type RequestSectionProps = {
  event: EventDetail;
  reveal: RevealState;
  onReveal: () => void;
  onHide: () => void;
};

/**
 * The webhook as Ingestion received it: query string, header lines and body, masked where the API masks them. The
 * operator can reveal the masked values (M1-7): they are fetched on request, shown here and in the response headers,
 * and dropped on Hide or when the screen closes.
 */
export function RequestSection({ event, reveal, onReveal, onHide }: RequestSectionProps) {
  const revealed = reveal.status === "revealed" ? reveal.values : undefined;
  const headers = revealed?.headers ?? event.headers;
  return (
    <section aria-labelledby="request-heading" className="flex flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2
          id="request-heading"
          className="flex flex-wrap items-baseline gap-x-2.5 text-base font-semibold"
        >
          Request
          <small className="text-xs font-normal text-muted-foreground">
            {revealed
              ? "as Ingestion received it · masked values revealed"
              : "as Ingestion received it · sensitive header and query values masked as ***"}
          </small>
        </h2>
        <div className="sm:ml-auto">
          {revealed ? (
            <Button type="button" variant="outline" size="sm" onClick={onHide}>
              <Icon name="lock" />
              Hide values
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReveal}
              disabled={reveal.status === "revealing"}
            >
              {reveal.status === "revealing" ? "Revealing…" : "Reveal masked values"}
            </Button>
          )}
        </div>
      </div>
      <p role="status" aria-atomic="true" className="sr-only">
        {revealed ? "Masked values revealed" : ""}
      </p>
      {revealed && (
        <p className="mt-2 text-xs text-muted-foreground">
          Shown until you hide them or leave this event. Each reveal is logged with your account,
          never the values.
        </p>
      )}
      {reveal.status === "failed" && (
        <div className="mt-3">
          <ProblemAlert
            view={{
              ...describeError(reveal.error, "event"),
              title: "Couldn't reveal the masked values",
            }}
            onRetry={onReveal}
          />
        </div>
      )}

      <SubHeading>Query string</SubHeading>
      <QueryStringView
        queryString={revealed ? revealed.queryString : event.queryString}
        revealed={revealed !== undefined}
      />

      <SubHeading
        note={`${headers.length === 1 ? "1 line" : `${String(headers.length)} lines`}, in the order received; duplicates kept`}
      >
        Headers
      </SubHeading>
      <div className="overflow-hidden rounded-lg border bg-card">
        <HeaderTable lines={headers} caption="Request headers" />
      </div>

      <SubHeading>Body</SubHeading>
      <BytesView
        bytes={event.body}
        label="request body"
        contentType={event.contentType}
        fileName={`webhook-${event.eventId}`}
      />
    </section>
  );
}

function SubHeading({ children, note }: { children: ReactNode; note?: string }) {
  return (
    <h3 className="mt-5 mb-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
      {children}
      {note && <small className="text-xs font-normal text-muted-foreground">{note}</small>}
    </h3>
  );
}

/**
 * The three states the API distinguishes stay distinct: no query string at all (null), an empty one (the URL ended in
 * "?"), and one masked whole because it could not be checked safely ("***").
 */
function QueryStringView({
  queryString,
  revealed,
}: {
  queryString: string | null;
  revealed: boolean;
}) {
  if (queryString === null) {
    return <p className="text-sm text-muted-foreground">No query string.</p>;
  }
  if (queryString === "") {
    return (
      <p className="text-sm text-muted-foreground">
        <span className="font-mono text-foreground">?</span> An empty query string.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="rounded-lg border bg-card px-3 py-2.5 font-mono text-[13px] [overflow-wrap:anywhere]">
        {queryString}
      </p>
      {queryString === "***" && !revealed && (
        <p className="text-xs text-muted-foreground">
          Masked whole: it could not be checked safely for secrets.
        </p>
      )}
    </div>
  );
}
