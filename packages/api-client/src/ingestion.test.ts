import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getIngestionStatus } from "./ingestion";

beforeEach(() => {
  vi.stubGlobal("location", new URL("http://hookferry.localhost:8080/operations"));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(response));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("getIngestionStatus", () => {
  it("returns the waiting count and the oldest time", async () => {
    const fetchMock = stubFetch(
      Response.json({ pendingCount: 3, oldestPendingSince: "2026-12-18T15:00:00Z" }),
    );

    const result = await getIngestionStatus();

    expect(result).toEqual({
      ok: true,
      data: { pendingCount: 3, oldestPendingSince: "2026-12-18T15:00:00Z" },
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/ingestion/status");
  });

  it("accepts nothing waiting", async () => {
    stubFetch(Response.json({ pendingCount: 0, oldestPendingSince: null }));

    expect(await getIngestionStatus()).toEqual({
      ok: true,
      data: { pendingCount: 0, oldestPendingSince: null },
    });
  });

  it("reports a negative count as a broken contract", async () => {
    stubFetch(Response.json({ pendingCount: -1, oldestPendingSince: null }));

    expect(await getIngestionStatus()).toMatchObject({
      ok: false,
      error: { kind: "invalid-response" },
    });
  });
});
