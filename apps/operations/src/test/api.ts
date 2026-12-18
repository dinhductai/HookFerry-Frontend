import { vi } from "vitest";

/*
 * Test helpers that stub fetch, the boundary below the API client: the real client, validation and query code run.
 * Every call gets a fresh Response, because a body can be read only once.
 */

export type Reply = () => Response | Promise<Response>;

export function json(
  body: unknown,
  init: { status?: number; correlationId?: string } = {},
): Response {
  const status = init.status ?? 200;
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": status >= 400 ? "application/problem+json" : "application/json",
      "X-Correlation-ID": init.correlationId ?? "corr-test",
    },
  });
}

export function problem(
  status: number,
  type: string,
  detail: string,
  correlationId = "corr-err",
): Response {
  return json(
    {
      type: `urn:hookferry:problem:${type}`,
      title: type,
      status,
      detail,
      instance: "/api/delivery/events",
      correlationId,
    },
    { status, correlationId },
  );
}

export const networkFailure = (): Promise<Response> =>
  Promise.reject(new TypeError("Failed to fetch"));

function pathOf(input: RequestInfo | URL | undefined): string {
  if (input === undefined) return "";
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

export const INGESTION_STATUS_PATH = "/api/ingestion/status";

/** Nothing waits in Ingestion's outbox: the pending-ingestion banner stays hidden. */
export const nothingPending = (): Response => json({ pendingCount: 0, oldestPendingSince: null });

/**
 * Stubs fetch with a function of the request path. The pending-ingestion banner's polls (M1-9) are answered by
 * `ingestionStatus`, nothing waiting by default, and stay out of the returned mock, so a test of another screen sees
 * only its own requests.
 */
export function stubApi(
  reply: (path: string) => Response | Promise<Response>,
  ingestionStatus: Reply = nothingPending,
) {
  const fetchMock = vi.fn<typeof fetch>((input) =>
    Promise.resolve().then(() => reply(pathOf(input))),
  );
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    pathOf(input) === INGESTION_STATUS_PATH
      ? Promise.resolve().then(ingestionStatus)
      : fetchMock(input, init),
  );
  return fetchMock;
}

/** Replies in order; the last reply repeats once the others are used. */
export function sequence(...replies: Reply[]): (path: string) => Response | Promise<Response> {
  let next = 0;
  return () => {
    const reply = replies[Math.min(next, replies.length - 1)];
    next += 1;
    if (!reply) {
      throw new Error("sequence() needs at least one reply");
    }
    return reply();
  };
}

export function requestedPaths(fetchMock: ReturnType<typeof stubApi>): string[] {
  return fetchMock.mock.calls.map((call) => pathOf(call[0]));
}
