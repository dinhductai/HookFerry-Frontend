import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORRELATION_HEADER, CSRF_HEADER, csrfToken, getJson, postJson } from "./index";

const ORIGIN = "http://127.0.0.1:5173";

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentUrl(fetchMock: ReturnType<typeof stubFetch>): unknown {
  return fetchMock.mock.calls[0]?.[0];
}

function sentInit(fetchMock: ReturnType<typeof stubFetch>): RequestInit {
  const init = fetchMock.mock.calls[0]?.[1];
  if (!init) {
    throw new Error("fetch was not called with a RequestInit");
  }
  return init;
}

function sentId(fetchMock: ReturnType<typeof stubFetch>): string | undefined {
  return (sentInit(fetchMock).headers as Record<string, string>)[CORRELATION_HEADER];
}

function jsonResponse(body: string, init: ResponseInit = {}): Response {
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

beforeEach(() => {
  // The page's origin; getJson resolves every path against it.
  vi.stubGlobal("location", new URL(`${ORIGIN}/operations`));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getJson: successful responses", () => {
  it("returns the body and sends a same-origin request that does not follow redirects", async () => {
    const fetchMock = stubFetch(Response.json({ items: [] }));

    const result = await getJson<{ items: unknown[] }>("/api/delivery/events");

    expect(result).toEqual({ ok: true, data: { items: [] } });
    expect(sentUrl(fetchMock)).toBe("/api/delivery/events");
    expect(sentInit(fetchMock)).toMatchObject({ credentials: "same-origin", redirect: "manual" });
    expect(sentId(fetchMock)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ["/api/delivery/./events/../events?limit=5", "/api/delivery/events?limit=5"],
    [`${ORIGIN}/api/delivery/events`, "/api/delivery/events"],
    ["/api/delivery/events#top", "/api/delivery/events"],
  ])("normalises %s to %s before calling", async (path, expected) => {
    const fetchMock = stubFetch(Response.json({}));

    await getJson(path);

    expect(sentUrl(fetchMock)).toBe(expected);
  });

  it("accepts a JSON media type with parameters or a +json suffix", async () => {
    stubFetch(
      jsonResponse('{"a":1}', {
        headers: { "Content-Type": "application/vnd.hookferry+json; charset=utf-8" },
      }),
    );

    await expect(getJson("/api/x")).resolves.toEqual({ ok: true, data: { a: 1 } });
  });
});

describe("getJson: path boundary", () => {
  it.each([
    "https://example.com/api/events",
    "//example.com/api/events",
    "javascript:alert(1)",
    "/internal/config",
    "/api",
    "/apiary/events",
    "/api/../internal/config",
    "/api/%2e%2e/internal/config",
    "/api/%2E%2E/%2e%2e/actuator",
    "/api\\..\\internal\\config",
    "/api/%2F..%2Finternal",
    "/api/a%5C..%5Cinternal",
  ])("refuses %s, which is not a same-origin /api/ path once normalised", async (path) => {
    const fetchMock = stubFetch(Response.json({}));

    await expect(getJson(path)).rejects.toThrow("same-origin /api/ paths");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("getJson: invalid and empty 2xx responses", () => {
  it.each([
    ["an empty body", jsonResponse(""), "The response body is empty"],
    ["a whitespace-only body", jsonResponse("  \n"), "The response body is empty"],
    ["204 No Content", new Response(null, { status: 204 }), "The response body is empty"],
    ["invalid JSON", jsonResponse("{not json"), "The response body is not valid JSON"],
    ["truncated JSON", jsonResponse('{"items": ['), "The response body is not valid JSON"],
    [
      "an HTML page",
      new Response("<!doctype html><title>HookFerry</title>", {
        headers: { "Content-Type": "text/html" },
      }),
      "Expected a JSON response but received text/html",
    ],
    [
      "JSON without a content type",
      new Response(new Blob(['{"a":1}'])),
      "Expected a JSON response but received no content type",
    ],
  ])("returns an invalid-response error for %s", async (_case, response, message) => {
    const fetchMock = stubFetch(response);

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "invalid-response",
        status: response.status,
        message,
        correlationId: sentId(fetchMock),
      },
    });
  });

  it("uses the server's correlation ID from the response header", async () => {
    stubFetch(
      jsonResponse("{oops", {
        headers: { "Content-Type": "application/json", [CORRELATION_HEADER]: "srv-7" },
      }),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", correlationId: "srv-7" },
    });
  });

  it("returns a network error when the body cannot be read", async () => {
    const failingBody = new ReadableStream({
      start(controller) {
        controller.error(new Error("connection reset"));
      },
    });
    const fetchMock = stubFetch(
      new Response(failingBody, { headers: { "Content-Type": "application/json" } }),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "network", message: "connection reset", correlationId: sentId(fetchMock) },
    });
  });
});

describe("getJson: redirects", () => {
  it.each([301, 302, 303, 307, 308])(
    "returns a redirect error for a %i response and does not follow it",
    async (status) => {
      const fetchMock = stubFetch(
        new Response(null, { status, headers: { Location: "https://example.com/steal" } }),
      );

      const result = await getJson("/api/delivery/events");

      expect(result).toEqual({
        ok: false,
        error: { kind: "redirect", status, correlationId: sentId(fetchMock) },
      });
      expect(fetchMock).toHaveBeenCalledOnce();
    },
  );

  it("reports 304 Not Modified as an http error, not a redirect", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 304 }));

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "http", status: 304, problem: undefined, correlationId: sentId(fetchMock) },
    });
  });

  it("returns a redirect error for a browser's opaque redirect response", async () => {
    const opaqueRedirect = {
      type: "opaqueredirect",
      status: 0,
      ok: false,
      headers: new Headers(),
    } as unknown as Response;
    const fetchMock = stubFetch(opaqueRedirect);

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "redirect", status: 0, correlationId: sentId(fetchMock) },
    });
  });
});

describe("getJson: error responses", () => {
  it("returns the Problem Details and their correlation ID on a 500", async () => {
    stubFetch(
      new Response(
        JSON.stringify({ title: "Internal error", status: 500, correlationId: "c-123" }),
        { status: 500, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "http",
        status: 500,
        problem: { title: "Internal error", status: 500, correlationId: "c-123" },
        correlationId: "c-123",
      },
    });
  });

  it("returns a 401 without a body as an http error with the sent correlation ID", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 401 }));

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "http", status: 401, problem: undefined, correlationId: sentId(fetchMock) },
    });
  });

  it("ignores a Problem Details body that is not valid JSON", async () => {
    const fetchMock = stubFetch(
      new Response("{broken", {
        status: 503,
        headers: { "Content-Type": "application/problem+json" },
      }),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "http", status: 503, problem: undefined, correlationId: sentId(fetchMock) },
    });
  });

  it("falls back to the sent correlation ID when the Problem Details one is not a string", async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify({ title: "Bad", correlationId: 42 }), {
        status: 400,
        headers: { "Content-Type": "application/problem+json" },
      }),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "http", status: 400, correlationId: sentId(fetchMock) },
    });
  });

  it("keeps only Problem Details fields with the expected type, format and length", async () => {
    stubFetch(
      new Response(
        JSON.stringify({
          type: "javascript:alert(1)",
          title: "x".repeat(201),
          status: "503",
          detail: "Delivery's database is not reachable.",
          instance: "/api/delivery/events",
          correlationId: "has spaces and <tags>",
          trace: "at org.example.Secret",
        }),
        { status: 503, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toMatchObject({
      ok: false,
      error: {
        kind: "http",
        problem: {
          detail: "Delivery's database is not reachable.",
          instance: "/api/delivery/events",
        },
      },
    });
    expect(
      !result.ok && result.error.kind === "http" && Object.keys(result.error.problem ?? {}),
    ).toEqual(["detail", "instance"]);
  });

  it("ignores a correlation ID header that is not in the backend's format", async () => {
    const fetchMock = stubFetch(
      new Response(null, { status: 502, headers: { [CORRELATION_HEADER]: "<script>" } }),
    );

    const result = await getJson("/api/delivery/events");

    expect(result).toMatchObject({ ok: false, error: { correlationId: sentId(fetchMock) } });
  });

  it("gives up on a request that gets no answer in time, as a network error", async () => {
    // A server that accepts the request and never answers: fetch settles only when its signal aborts, with the
    // TimeoutError a browser reports for AbortSignal.timeout.
    const fetchMock = vi.fn<typeof fetch>(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("signal timed out", "TimeoutError"));
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await getJson("/api/delivery/events", { timeoutMillis: 20 });

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "network",
        message: "The request timed out",
        correlationId: sentId(fetchMock),
      },
    });
  });

  it("always gives fetch a signal, so every request can time out", async () => {
    const fetchMock = stubFetch(Response.json({}));

    await getJson("/api/delivery/events");

    const signal = sentInit(fetchMock).signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

  it("returns a network error with the sent correlation ID when fetch fails", async () => {
    const fetchMock = stubFetch(new TypeError("Failed to fetch"));

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: { kind: "network", message: "Failed to fetch", correlationId: sentId(fetchMock) },
    });
  });
});

describe("postJson: the CSRF token", () => {
  function stubCookies(cookie: string) {
    vi.stubGlobal("document", { cookie });
  }

  it("sends the XSRF-TOKEN cookie's value in X-XSRF-TOKEN, with the same guarantees as getJson", async () => {
    stubCookies("other=1; XSRF-TOKEN=a%2Fb%3Dc-1; HOOKFERRY_THEME=x");
    const fetchMock = stubFetch(Response.json({ providerSignedOut: true }));

    const result = await postJson<{ providerSignedOut: boolean }>("/api/auth/logout");

    expect(result).toEqual({ ok: true, data: { providerSignedOut: true } });
    expect(sentInit(fetchMock)).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      redirect: "manual",
    });
    expect(sentInit(fetchMock).body).toBeUndefined();
    expect((sentInit(fetchMock).headers as Record<string, string>)[CSRF_HEADER]).toBe("a/b=c-1");
    expect(sentId(fetchMock)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ["no cookie at all", ""],
    ["another cookie only", "HOOKFERRY_THEME=x"],
    ["an empty token", "XSRF-TOKEN="],
    ["a cookie whose name only ends with it", "MY-XSRF-TOKEN=abc"],
  ])("sends no CSRF header with %s, so the BFF refuses the request", async (_, cookie) => {
    stubCookies(cookie);
    const fetchMock = stubFetch(Response.json({}));

    await postJson("/api/auth/logout");

    expect(sentInit(fetchMock).headers).not.toHaveProperty(CSRF_HEADER);
  });

  it("never sends the CSRF token on a GET", async () => {
    stubCookies("XSRF-TOKEN=abc");
    const fetchMock = stubFetch(Response.json({}));

    await getJson("/api/session");

    expect(sentInit(fetchMock).headers).not.toHaveProperty(CSRF_HEADER);
  });

  it("reads no token where there is no document", () => {
    expect(csrfToken()).toBeUndefined();
  });

  it("returns the BFF's 403 as an http error with its Problem Details", async () => {
    const fetchMock = stubFetch(
      new Response(
        JSON.stringify({
          type: "urn:hookferry:problem:csrf-token-invalid",
          title: "Forbidden",
          status: 403,
        }),
        { status: 403, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    const result = await postJson("/api/auth/logout");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      ok: false,
      error: {
        kind: "http",
        status: 403,
        problem: { type: "urn:hookferry:problem:csrf-token-invalid" },
      },
    });
  });

  it("refuses a path outside /api/, as getJson does", async () => {
    stubFetch(Response.json({}));

    await expect(postJson("/auth/realms/hookferry/protocol/openid-connect/logout")).rejects.toThrow(
      "api-client only calls same-origin /api/ paths",
    );
  });
});
