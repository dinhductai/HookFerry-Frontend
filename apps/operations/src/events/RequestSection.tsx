import type { EventDetail } from "@hookferry/api-client";
import type { ReactNode } from "react";
import { BytesView, HeaderTable } from "./parts";

/** The webhook as Ingestion received it: query string, header lines and body, masked where the API masks them. */
export function RequestSection({ event }: { event: EventDetail }) {
  return (
    <section aria-labelledby="request-heading" className="flex flex-col">
      <h2
        id="request-heading"
        className="flex flex-wrap items-baseline gap-x-2.5 text-base font-semibold"
      >
        Request
        <small className="text-xs font-normal text-muted-foreground">
          as Ingestion received it · sensitive header and query values masked as ***
        </small>
      </h2>

      <SubHeading>Query string</SubHeading>
      <QueryStringView queryString={event.queryString} />

      <SubHeading
        note={`${event.headers.length === 1 ? "1 line" : `${String(event.headers.length)} lines`}, in the order received; duplicates kept`}
      >
        Headers
      </SubHeading>
      <div className="overflow-hidden rounded-lg border bg-card">
        <HeaderTable lines={event.headers} caption="Request headers" />
      </div>

      <SubHeading>Body</SubHeading>
      <BytesView bytes={event.body} label="request body" contentType={event.contentType} />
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
function QueryStringView({ queryString }: { queryString: string | null }) {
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
      {queryString === "***" && (
        <p className="text-xs text-muted-foreground">
          Masked whole: it could not be checked safely for secrets.
        </p>
      )}
    </div>
  );
}
