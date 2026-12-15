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
      instance: "/api/management/projects",
      correlationId,
    },
    { status, correlationId },
  );
}

export const networkFailure = (): Promise<Response> =>
  Promise.reject(new TypeError("Failed to fetch"));

/**
 * Stubs fetch with a function of the request path. Returns the mock, whose calls show the paths requested and their
 * signals.
 */
function pathOf(input: RequestInfo | URL | undefined): string {
  if (input === undefined) return "";
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

export function stubApi(reply: (path: string) => Response | Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>((input) =>
    Promise.resolve().then(() => reply(pathOf(input))),
  );
  vi.stubGlobal("fetch", fetchMock);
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

/** One request as the page sent it. */
export type SentRequest = {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string | undefined;
};

/** Stubs fetch with a function of the whole request; the returned list records every request in order. */
export function stubRequests(reply: (request: SentRequest) => Response | Promise<Response>) {
  const sent: SentRequest[] = [];
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const request: SentRequest = {
      method: init?.method ?? "GET",
      path: pathOf(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: typeof init?.body === "string" ? init.body : undefined,
    };
    sent.push(request);
    return Promise.resolve().then(() => reply(request));
  });
  vi.stubGlobal("fetch", fetchMock);
  return { fetchMock, sent };
}

/** A 204 answer to a delete. */
export const noContent = (): Response =>
  new Response(null, { status: 204, headers: { "X-Correlation-ID": "corr-test" } });
