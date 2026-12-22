import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiRequestError,
  CORRELATION_HEADER,
  getEvent,
  isEventId,
  isTransient,
  listEvents,
  revealEvent,
  type ApiError,
  type EventDetail,
  type EventList,
} from "./index";

const ORIGIN = "http://127.0.0.1:5174";
const EVENT_ID = "3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f";
const ENDPOINT_ID = "7d1e5a20-1b2c-4d3e-8f40-5a6b7c8d9e0f";
const RUN_ID = "7a2b91c4-0d1e-4f2a-9b3c-4d5e6f708192";

function summary(overrides: Record<string, unknown> = {}): Record<string, unknown> {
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
      lastAttempt: {
        attemptNumber: 1,
        startedAt: "2026-11-30T07:32:07.140Z",
        finishedAt: "2026-11-30T07:32:07.352Z",
        outcome: "SUCCEEDED",
        statusCode: 200,
        durationMillis: 212,
      },
    },
    ...overrides,
  };
}

function attempt(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    attemptNumber: 1,
    startedAt: "2026-11-30T07:32:07.140Z",
    finishedAt: "2026-11-30T07:32:07.352Z",
    outcome: "SUCCEEDED",
    statusCode: 200,
    durationMillis: 212,
    errorDetail: null,
    responseHeaders: [{ name: "Set-Cookie", value: "***" }],
    responseExcerpt: { encoding: "utf-8", data: "", size: 0 },
    ...overrides,
  };
}

function detail(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    eventId: EVENT_ID,
    endpointId: ENDPOINT_ID,
    endpointName: null,
    receivedAt: "2026-11-30T07:32:07Z",
    contentType: null,
    correlationId: "b6f1c2d3-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
    sourceIp: "172.18.0.1",
    headers: [
      { name: "Authorization", value: "Bearer ***" },
      { name: "Via", value: "1.1 proxy-a" },
      { name: "Via", value: "1.1 proxy-b" },
    ],
    queryString: "",
    body: { encoding: "base64", data: "AAEC", size: 3 },
    bodySha256: "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    runs: [
      {
        runId: RUN_ID,
        kind: "INITIAL",
        status: "IN_PROGRESS",
        cancelReason: null,
        attemptCount: 2,
        nextAttemptAt: null,
        createdAt: "2026-11-30T07:32:07.130Z",
        finishedAt: null,
        attempts: [
          attempt({
            outcome: "INTERRUPTED",
            statusCode: null,
            durationMillis: null,
            errorDetail: "LEASE_EXPIRED",
            responseHeaders: null,
            responseExcerpt: null,
          }),
          attempt({
            attemptNumber: 2,
            finishedAt: null,
            outcome: null,
            statusCode: null,
            durationMillis: null,
            responseHeaders: null,
            responseExcerpt: null,
          }),
        ],
      },
    ],
    ...overrides,
  };
}

function stubJson(body: unknown, init: ResponseInit = {}) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
        ...init,
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubGlobal("location", new URL(`${ORIGIN}/operations`));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("listEvents", () => {
  it("asks for the latest 50 events by default and returns the checked list", async () => {
    const fetchMock = stubJson({ nextCursor: null, events: [summary()] });

    const result = await listEvents();

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/delivery/events?limit=50");
    expect(result).toEqual({ ok: true, data: { nextCursor: null, events: [summary()] } });
  });

  it("passes the limit through, and the caller's abort signal aborts the request", async () => {
    const fetchMock = stubJson({ nextCursor: null, events: [] });
    const controller = new AbortController();

    await listEvents({ limit: 10, signal: controller.signal });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/delivery/events?limit=10");
    const sent = fetchMock.mock.calls[0]?.[1]?.signal;
    expect(sent?.aborted).toBe(false);
    controller.abort();
    expect(sent?.aborted).toBe(true);
  });

  it("asks for the page before a cursor, and returns the next one", async () => {
    const fetchMock = stubJson({ events: [summary()], nextCursor: "test_only-cursor" });

    const result = await listEvents({ before: "a&b" });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/delivery/events?limit=50&before=a%26b");
    expect(result).toMatchObject({ ok: true, data: { nextCursor: "test_only-cursor" } });
  });

  it.each([0, 201, 1.5, Number.NaN])("refuses limit %s before calling", (limit) => {
    const fetchMock = stubJson({ nextCursor: null, events: [] });

    expect(() => listEvents({ limit })).toThrow(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps null values as null and drops fields the contract does not declare", async () => {
    stubJson({
      nextCursor: null,
      events: [summary({ endpointName: null, contentType: null, latestRun: null, extra: "x" })],
      cursor: "later",
    });

    const result = await listEvents();

    const expected: EventList = {
      nextCursor: null,
      events: [
        {
          eventId: EVENT_ID,
          endpointId: ENDPOINT_ID,
          endpointName: null,
          receivedAt: "2026-11-30T07:32:07.123456Z",
          contentType: null,
          bodySize: 1234,
          latestRun: null,
        },
      ],
    };
    expect(result).toEqual({ ok: true, data: expected });
  });

  it("accepts a cancelled run with its reason (M1-5)", async () => {
    const cancelled = {
      ...(summary().latestRun as object),
      status: "CANCELLED",
      cancelReason: "DESTINATION_CHANGED",
      attemptCount: 0,
      nextAttemptAt: null,
      lastAttempt: null,
    };
    stubJson({ nextCursor: null, events: [summary({ latestRun: cancelled })] });

    const result = await listEvents();

    expect(result).toEqual({
      ok: true,
      data: { nextCursor: null, events: [summary({ latestRun: cancelled })] },
    });
  });

  it.each([
    ["a list that is not an object", [], "$ is not an object"],
    ["a missing events array", {}, "$.events is not an array"],
    [
      "a missing required nullable field",
      { nextCursor: null, events: [summary({ endpointName: undefined })] },
      "$.events[0].endpointName is not a string",
    ],
    [
      "an unknown run status",
      {
        nextCursor: null,
        events: [summary({ latestRun: { ...(summary().latestRun as object), status: "PAUSED" } })],
      },
      "$.events[0].latestRun.status is not one of",
    ],
    [
      "an unknown cancel reason",
      {
        nextCursor: null,
        events: [
          summary({ latestRun: { ...(summary().latestRun as object), cancelReason: "PAUSED" } }),
        ],
      },
      "$.events[0].latestRun.cancelReason is not one of",
    ],
    [
      "a run without its cancel reason field",
      {
        nextCursor: null,
        events: [
          summary({ latestRun: { ...(summary().latestRun as object), cancelReason: undefined } }),
        ],
      },
      "$.events[0].latestRun.cancelReason is not one of",
    ],
    [
      "an event ID that is not a UUID",
      { nextCursor: null, events: [summary({ eventId: "123" })] },
      "$.events[0].eventId is not a UUID",
    ],
    [
      "a negative body size",
      { nextCursor: null, events: [summary({ bodySize: -1 })] },
      "$.events[0].bodySize is not a whole number",
    ],
    [
      "a time without a zone",
      { nextCursor: null, events: [summary({ receivedAt: "2026-11-30T07:32:07" })] },
      "$.events[0].receivedAt is not an ISO-8601 UTC timestamp",
    ],
    [
      "a status code out of range",
      {
        nextCursor: null,
        events: [
          summary({
            latestRun: {
              ...(summary().latestRun as object),
              lastAttempt: {
                ...(summary().latestRun as Record<string, object>).lastAttempt,
                statusCode: 99,
              },
            },
          }),
        ],
      },
      "$.events[0].latestRun.lastAttempt.statusCode",
    ],
  ])("returns an invalid-response error for %s, naming the field", async (_case, body, message) => {
    const fetchMock = stubJson(body);

    const result = await listEvents();

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatchObject({ kind: "invalid-response", status: 200 });
    expect(result.error.kind === "invalid-response" && result.error.message).toContain(message);
    const sent = (fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>)[
      CORRELATION_HEADER
    ];
    expect(result.error.correlationId).toBe(sent);
  });

  it("never puts the offending value in the error message", async () => {
    stubJson({
      nextCursor: null,
      events: [summary({ contentType: ["test-only-marker <script>alert(1)</script>"] })],
    });

    const result = await listEvents();

    expect(result).toMatchObject({ ok: false, error: { kind: "invalid-response" } });
    expect(JSON.stringify(result)).not.toContain("test-only-marker");
  });
});

describe("getEvent", () => {
  it("calls the event's path and returns the whole detail, in the order received", async () => {
    const fetchMock = stubJson(detail());

    const result = await getEvent(EVENT_ID);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/delivery/events/${EVENT_ID}`);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const event: EventDetail = result.data;
    expect(event.headers.map((h) => h.value)).toEqual(["Bearer ***", "1.1 proxy-a", "1.1 proxy-b"]);
    expect(event.queryString).toBe("");
    expect(event.body).toEqual({ encoding: "base64", data: "AAEC", size: 3 });
    expect(event.runs[0]?.attempts.map((a) => [a.attemptNumber, a.outcome])).toEqual([
      [1, "INTERRUPTED"],
      [2, null],
    ]);
  });

  it("keeps an empty response excerpt apart from an absent one", async () => {
    stubJson(detail({ runs: [{ ...(detail().runs as object[])[0], attempts: [attempt()] }] }));

    const result = await getEvent(EVENT_ID);

    expect(result.ok && result.data.runs[0]?.attempts[0]?.responseExcerpt).toEqual({
      encoding: "utf-8",
      data: "",
      size: 0,
    });
  });

  it.each([
    [
      "a SHA-256 in upper case",
      detail({ bodySha256: "9F86D081884C7D659A2FEAA0C55AD015A3BF4F1B2B0B822CD15D6C15B0F00A08" }),
      "$.bodySha256",
    ],
    [
      "an unknown body encoding",
      detail({ body: { encoding: "gzip", data: "", size: 0 } }),
      "$.body.encoding",
    ],
    [
      "an attempt number of 0",
      detail({
        runs: [{ ...(detail().runs as object[])[0], attempts: [attempt({ attemptNumber: 0 })] }],
      }),
      "$.runs[0].attempts[0].attemptNumber",
    ],
    [
      "an unknown attempt outcome",
      detail({
        runs: [{ ...(detail().runs as object[])[0], attempts: [attempt({ outcome: "RETRYING" })] }],
      }),
      "$.runs[0].attempts[0].outcome",
    ],
    [
      "headers that are not an array",
      detail({ headers: { Authorization: "x" } }),
      "$.headers is not an array",
    ],
  ])("returns an invalid-response error for %s", async (_case, body, path) => {
    stubJson(body);

    const result = await getEvent(EVENT_ID);

    expect(result.ok).toBe(false);
    expect(
      !result.ok && result.error.kind === "invalid-response" && result.error.message,
    ).toContain(path);
  });

  it.each(["123", "", "../internal", `${EVENT_ID}/x`, `${EVENT_ID}?limit=1`])(
    "refuses the ID %j before calling",
    (id) => {
      const fetchMock = stubJson(detail());

      expect(() => getEvent(id)).toThrow(RangeError);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("accepts an upper-case UUID, as the API does", () => {
    expect(isEventId(EVENT_ID.toUpperCase())).toBe(true);
    expect(isEventId("3f2c9a1e7b4d4c1a9e2f0a1b2c3d4e5f")).toBe(false);
  });

  it("returns the checked Problem Details of a 404", async () => {
    stubJson(
      {
        type: "urn:hookferry:problem:event-not-found",
        title: "Event not found",
        status: 404,
        detail: "No event with this ID is stored.",
        instance: "/api/delivery/events",
        correlationId: "corr-404",
        stack: "java.lang.IllegalStateException at …",
      },
      { status: 404, headers: { "Content-Type": "application/problem+json" } },
    );

    const result = await getEvent(EVENT_ID);

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "http",
        status: 404,
        problem: {
          type: "urn:hookferry:problem:event-not-found",
          title: "Event not found",
          status: 404,
          detail: "No event with this ID is stored.",
          instance: "/api/delivery/events",
          correlationId: "corr-404",
        },
        correlationId: "corr-404",
      },
    });
  });

  it("returns a network error when the request is aborted", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(() =>
        Promise.reject(new DOMException("The operation was aborted.", "AbortError")),
      ),
    );

    const result = await getEvent(EVENT_ID, { signal: AbortSignal.abort() });

    expect(result).toMatchObject({ ok: false, error: { kind: "network" } });
  });
});

describe("revealEvent", () => {
  const revealed = {
    eventId: EVENT_ID,
    headers: [
      { name: "Authorization", value: "Bearer test-only-secret" },
      { name: "X-Test", value: "<script>alert(1)</script>" },
    ],
    queryString: "token=test-only",
    attempts: [
      { runId: RUN_ID, attemptNumber: 2, responseHeaders: [{ name: "Set-Cookie", value: "s=1" }] },
    ],
  };

  it("posts no body with the CSRF header and returns the checked values, in the order received", async () => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=csrf-1" });
    const fetchMock = stubJson({ ...revealed, extra: 1 });

    const result = await revealEvent(EVENT_ID);

    expect(result).toEqual({ ok: true, data: revealed });
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(path).toBe(`/api/delivery/events/${EVENT_ID}/reveal`);
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(headers["X-XSRF-TOKEN"]).toBe("csrf-1");
    expect(headers).not.toHaveProperty("Content-Type");
  });

  it.each([
    ["a missing query string", { queryString: undefined }, "$.queryString"],
    [
      "an attempt without its run",
      { attempts: [{ attemptNumber: 1, responseHeaders: [] }] },
      "runId",
    ],
    [
      "an attempt with null headers",
      { attempts: [{ runId: RUN_ID, attemptNumber: 1, responseHeaders: null }] },
      "responseHeaders",
    ],
  ])("reports %s as a broken contract, without the values", async (_, overrides, field) => {
    stubJson({ ...revealed, ...overrides });

    const result = await revealEvent(EVENT_ID);

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", message: expect.stringContaining(field) as string },
    });
    expect(JSON.stringify(result)).not.toContain("test-only");
  });

  it("refuses an ID that is not a UUID without calling the API", () => {
    const fetchMock = stubJson(revealed);

    expect(() => revealEvent("../events")).toThrow(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("error helpers", () => {
  const id = "c-1";
  it.each<[ApiError, boolean]>([
    [{ kind: "network", message: "Failed to fetch", correlationId: id }, true],
    [{ kind: "http", status: 500, problem: undefined, correlationId: id }, true],
    [{ kind: "http", status: 503, problem: undefined, correlationId: id }, true],
    [{ kind: "http", status: 400, problem: undefined, correlationId: id }, false],
    [{ kind: "http", status: 401, problem: undefined, correlationId: id }, false],
    [{ kind: "http", status: 403, problem: undefined, correlationId: id }, false],
    [{ kind: "http", status: 404, problem: undefined, correlationId: id }, false],
    [{ kind: "redirect", status: 302, correlationId: id }, false],
    [{ kind: "invalid-response", status: 200, message: "x", correlationId: id }, false],
  ])("treats %j as transient: %s", (error, transient) => {
    expect(isTransient(error)).toBe(transient);
  });

  it("names only the kind and status in an ApiRequestError's message", () => {
    const error = new ApiRequestError({
      kind: "invalid-response",
      status: 200,
      message:
        "The response does not match the API contract: $.events[0].endpointName is not a string",
      correlationId: id,
    });

    expect(error.message).toBe("invalid-response");
    expect(
      new ApiRequestError({ kind: "http", status: 503, problem: undefined, correlationId: id })
        .message,
    ).toBe("http 503");
  });
});
