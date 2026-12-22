import type {
  AttemptDetail,
  EventDetail,
  EventSummary,
  LastAttempt,
  RunDetail,
} from "@hookferry/api-client";

/* Illustrative API data, typed against the generated contract. */

export const EVENT_ID = "3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f";
export const OTHER_EVENT_ID = "9b1d44c0-2f3e-4a5b-9c8d-1e2f3a4b5c6d";
export const ENDPOINT_ID = "7d1e5a20-1b2c-4d3e-8f40-5a6b7c8d9e0f";
export const RUN_ID = "7a2b91c4-0d1e-4f2a-9b3c-4d5e6f708192";
export const SECOND_RUN_ID = "f1e2d3c4-5b6a-4978-8a9b-0c1d2e3f4a5b";

export function lastAttempt(overrides: Partial<LastAttempt> = {}): LastAttempt {
  return {
    attemptNumber: 1,
    startedAt: "2026-11-30T07:32:07.140Z",
    finishedAt: "2026-11-30T07:32:07.352Z",
    outcome: "SUCCEEDED",
    statusCode: 200,
    durationMillis: 212,
    ...overrides,
  };
}

export function summary(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    eventId: EVENT_ID,
    endpointId: ENDPOINT_ID,
    endpointName: "demo-echo",
    receivedAt: "2026-11-30T07:32:07.123456Z",
    contentType: "application/json",
    bodySize: 1234,
    latestRun: {
      runId: RUN_ID,
      kind: "INITIAL",
      status: "SUCCEEDED",
      cancelReason: null,
      attemptCount: 1,
      nextAttemptAt: null,
      lastAttempt: lastAttempt(),
    },
    ...overrides,
  };
}

export function attempt(overrides: Partial<AttemptDetail> = {}): AttemptDetail {
  return {
    attemptNumber: 1,
    startedAt: "2026-11-30T07:32:07.140Z",
    finishedAt: "2026-11-30T07:32:07.352Z",
    outcome: "SUCCEEDED",
    statusCode: 200,
    durationMillis: 212,
    errorDetail: null,
    responseHeaders: [
      { name: "Content-Type", value: "application/json" },
      { name: "Set-Cookie", value: "***" },
    ],
    responseExcerpt: { encoding: "utf-8", data: '{"status":"ok"}', size: 15 },
    ...overrides,
  };
}

export function run(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    runId: RUN_ID,
    kind: "INITIAL",
    status: "SUCCEEDED",
    cancelReason: null,
    attemptCount: 1,
    nextAttemptAt: null,
    createdAt: "2026-11-30T07:32:07.130Z",
    finishedAt: "2026-11-30T07:32:07.360Z",
    attempts: [attempt()],
    ...overrides,
  };
}

export function detail(overrides: Partial<EventDetail> = {}): EventDetail {
  return {
    eventId: EVENT_ID,
    endpointId: ENDPOINT_ID,
    endpointName: "demo-echo",
    receivedAt: "2026-11-30T07:32:07.123456Z",
    contentType: "application/json",
    correlationId: "b6f1c2d3-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    sourceIp: "172.18.0.1",
    headers: [
      { name: "Host", value: "127.0.0.1:8091" },
      { name: "Authorization", value: "Bearer ***" },
      { name: "Via", value: "1.1 proxy-a" },
      { name: "Via", value: "1.1 proxy-b" },
    ],
    queryString: "source=github&token=***&page=2",
    body: { encoding: "utf-8", data: '{"title":"<script>alert(1)</script>"}', size: 37 },
    bodySha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    runs: [run()],
    ...overrides,
  };
}
