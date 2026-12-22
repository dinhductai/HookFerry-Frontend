import {
  arrayOf,
  integer,
  matching,
  nullable,
  object,
  oneOf,
  string,
  timestamp,
  uuid,
  UUID_PATTERN,
  type Validator,
} from "./contract";
import type { components } from "./generated/delivery";
import { getJson, postJson, type ApiResult } from "./index";

/*
 * Delivery's query API (since S9): the stored webhooks with their delivery runs and attempts. The types come from the
 * generated OpenAPI types; the validators below check each response against them at runtime. Every validator map
 * names every field of its type, so a contract change that adds or retypes a field fails to compile here.
 */

type Schemas = components["schemas"];
export type EventList = Schemas["EventList"];
export type EventSummary = Schemas["EventSummary"];
export type LatestRun = Schemas["LatestRun"];
export type LastAttempt = Schemas["LastAttempt"];
export type EventDetail = Schemas["EventDetail"];
export type RunDetail = Schemas["RunDetail"];
export type AttemptDetail = Schemas["AttemptDetail"];
export type HeaderLine = Schemas["HeaderLine"];
export type EncodedBytes = Schemas["EncodedBytes"];
export type RevealedEvent = Schemas["RevealedEvent"];
export type RevealedAttempt = Schemas["RevealedAttempt"];
export type RunStatus = RunDetail["status"];
export type CancelReason = NonNullable<RunDetail["cancelReason"]>;
export type AttemptOutcome = NonNullable<AttemptDetail["outcome"]>;

/** Every run status; the `Record` makes the compiler insist on all of them. */
export const RUN_STATUSES: Record<RunStatus, true> = {
  QUEUED: true,
  IN_PROGRESS: true,
  SUCCEEDED: true,
  FAILED: true,
  EXHAUSTED: true,
  CANCELLED: true,
};

/** Why a run was cancelled (M1-5); `null` unless the run is CANCELLED. */
export const CANCEL_REASONS: Record<CancelReason, true> = {
  ENDPOINT_DISABLED: true,
  ENDPOINT_DELETED: true,
  DESTINATION_CHANGED: true,
  ENDPOINT_UNKNOWN: true,
};

/** Every attempt outcome; `null` (an attempt in flight) is checked separately. */
export const ATTEMPT_OUTCOMES: Record<AttemptOutcome, true> = {
  SUCCEEDED: true,
  HTTP_ERROR: true,
  TIMEOUT: true,
  CONNECTION_ERROR: true,
  BLOCKED: true,
  INTERRUPTED: true,
};

const ENCODINGS: Record<EncodedBytes["encoding"], true> = { "utf-8": true, base64: true };

/** The page size the API applies when none is given, and its bounds. */
export const DEFAULT_EVENT_LIMIT = 50;
const MAX_EVENT_LIMIT = 200;

const count = integer(0);
const httpStatus = integer(100, 599);
const runStatus = oneOf(RUN_STATUSES);
const cancelReason = nullable(oneOf(CANCEL_REASONS));
const attemptOutcome = nullable(oneOf(ATTEMPT_OUTCOMES));

const encodedBytes: Validator<EncodedBytes> = object<EncodedBytes>({
  encoding: oneOf(ENCODINGS),
  data: string,
  size: count,
});

const headerLine: Validator<HeaderLine> = object<HeaderLine>({ name: string, value: string });

const lastAttempt: Validator<LastAttempt> = object<LastAttempt>({
  attemptNumber: integer(1),
  startedAt: timestamp,
  finishedAt: nullable(timestamp),
  outcome: attemptOutcome,
  statusCode: nullable(httpStatus),
  durationMillis: nullable(count),
});

const latestRun: Validator<LatestRun> = object<LatestRun>({
  runId: uuid,
  kind: string,
  status: runStatus,
  cancelReason,
  attemptCount: count,
  nextAttemptAt: nullable(timestamp),
  lastAttempt: nullable(lastAttempt),
});

const eventSummary: Validator<EventSummary> = object<EventSummary>({
  eventId: uuid,
  endpointId: uuid,
  endpointName: nullable(string),
  receivedAt: timestamp,
  contentType: nullable(string),
  bodySize: count,
  latestRun: nullable(latestRun),
});

export const eventList: Validator<EventList> = object<EventList>({
  events: arrayOf(eventSummary),
  nextCursor: nullable(string),
});

const attemptDetail: Validator<AttemptDetail> = object<AttemptDetail>({
  attemptNumber: integer(1),
  startedAt: timestamp,
  finishedAt: nullable(timestamp),
  outcome: attemptOutcome,
  statusCode: nullable(httpStatus),
  durationMillis: nullable(count),
  errorDetail: nullable(string),
  responseHeaders: nullable(arrayOf(headerLine)),
  responseExcerpt: nullable(encodedBytes),
});

const runDetail: Validator<RunDetail> = object<RunDetail>({
  runId: uuid,
  kind: string,
  status: runStatus,
  cancelReason,
  attemptCount: count,
  nextAttemptAt: nullable(timestamp),
  createdAt: timestamp,
  finishedAt: nullable(timestamp),
  attempts: arrayOf(attemptDetail),
});

export const eventDetail: Validator<EventDetail> = object<EventDetail>({
  eventId: uuid,
  endpointId: uuid,
  endpointName: nullable(string),
  receivedAt: timestamp,
  contentType: nullable(string),
  correlationId: string,
  sourceIp: nullable(string),
  headers: arrayOf(headerLine),
  queryString: nullable(string),
  body: encodedBytes,
  bodySha256: matching(/^[0-9a-f]{64}$/, "a lower-case SHA-256 in hexadecimal"),
  runs: arrayOf(runDetail),
});

const revealedAttempt: Validator<RevealedAttempt> = object<RevealedAttempt>({
  runId: uuid,
  attemptNumber: integer(1),
  responseHeaders: arrayOf(headerLine),
});

export const revealedEvent: Validator<RevealedEvent> = object<RevealedEvent>({
  eventId: uuid,
  headers: arrayOf(headerLine),
  queryString: nullable(string),
  attempts: arrayOf(revealedAttempt),
});

/** Whether `value` is an event ID the API accepts: a UUID in its 8-4-4-4-12 form, in either case. */
export function isEventId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * `GET /api/delivery/events?limit=…&before=…`: at most `limit` events (1 to 200, default 50), newest first. `before` is
 * the `nextCursor` of the page before this one; without it, the newest events.
 */
export function listEvents(
  options: { limit?: number; before?: string; signal?: AbortSignal } = {},
): Promise<ApiResult<EventList>> {
  const limit = options.limit ?? DEFAULT_EVENT_LIMIT;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_EVENT_LIMIT) {
    throw new RangeError(`limit must be a whole number from 1 to ${String(MAX_EVENT_LIMIT)}`);
  }
  const before =
    options.before === undefined ? "" : `&before=${encodeURIComponent(options.before)}`;
  return getJson(`/api/delivery/events?limit=${String(limit)}${before}`, {
    validate: eventList,
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

/** `GET /api/delivery/events/{eventId}`. Throws for an ID that is not a UUID: check it with {@link isEventId}. */
export function getEvent(
  eventId: string,
  options: { signal?: AbortSignal } = {},
): Promise<ApiResult<EventDetail>> {
  if (!isEventId(eventId)) {
    throw new RangeError("eventId must be a UUID");
  }
  return getJson(`/api/delivery/events/${eventId}`, {
    validate: eventDetail,
    ...(options.signal ? { signal: options.signal } : {}),
  });
}

/**
 * `POST /api/delivery/events/{eventId}/reveal` (M1-7): the values the detail masks, unmasked, exactly as stored: the
 * request's header lines and query string, and the response header lines of each attempt that received a response.
 * A POST with the CSRF header and no body; Delivery logs who asked, never a value. Keep the answer in memory only, for
 * as long as it is shown: never in a cache, storage or the URL. Throws for an ID that is not a UUID.
 */
export function revealEvent(
  eventId: string,
  options: { signal?: AbortSignal } = {},
): Promise<ApiResult<RevealedEvent>> {
  if (!isEventId(eventId)) {
    throw new RangeError("eventId must be a UUID");
  }
  return postJson(`/api/delivery/events/${eventId}/reveal`, {
    validate: revealedEvent,
    ...(options.signal ? { signal: options.signal } : {}),
  });
}
