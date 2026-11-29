import { afterEach, describe, expect, it, vi } from "vitest";
import { CORRELATION_HEADER, getJson } from "./index";

function stubFetch(response: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentInit(fetchMock: ReturnType<typeof stubFetch>): RequestInit {
  const init = fetchMock.mock.calls[0]?.[1];
  if (!init) {
    throw new Error("fetch was not called with a RequestInit");
  }
  return init;
}

function sentHeaders(fetchMock: ReturnType<typeof stubFetch>): Record<string, string> {
  return sentInit(fetchMock).headers as Record<string, string>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getJson", () => {
  it("returns the body and sends a same-origin request with a correlation ID", async () => {
    const fetchMock = stubFetch(Response.json({ items: [] }));

    const result = await getJson<{ items: unknown[] }>("/api/delivery/events");

    expect(result).toEqual({ ok: true, data: { items: [] } });
    expect(sentInit(fetchMock).credentials).toBe("same-origin");
    expect(sentHeaders(fetchMock)[CORRELATION_HEADER]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns the Problem Details and their correlation ID on a 500", async () => {
    stubFetch(
      new Response(
        JSON.stringify({ title: "Internal error", status: 500, correlationId: "c-123" }),
        {
          status: 500,
          headers: { "Content-Type": "application/problem+json" },
        },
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
      error: {
        kind: "http",
        status: 401,
        problem: undefined,
        correlationId: sentHeaders(fetchMock)[CORRELATION_HEADER],
      },
    });
  });

  it("returns a network error with the sent correlation ID when fetch fails", async () => {
    const fetchMock = stubFetch(new TypeError("Failed to fetch"));

    const result = await getJson("/api/delivery/events");

    expect(result).toEqual({
      ok: false,
      error: {
        kind: "network",
        message: "Failed to fetch",
        correlationId: sentHeaders(fetchMock)[CORRELATION_HEADER],
      },
    });
  });

  it.each(["https://example.com/api/events", "//example.com/api/events", "/internal/config"])(
    "refuses %s, which is not a same-origin /api/ path",
    async (path) => {
      const fetchMock = stubFetch(Response.json({}));

      await expect(getJson(path)).rejects.toThrow("same-origin /api/ paths");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );
});
