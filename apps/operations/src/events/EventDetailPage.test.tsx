import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { json, problem, requestedPaths, sequence, stubApi } from "../test/api";
import { browserSignals, resetBrowserSignals } from "../test/browser";
import {
  attempt,
  detail,
  EVENT_ID,
  OTHER_EVENT_ID,
  run,
  RUN_ID,
  SECOND_RUN_ID,
  summary,
} from "../test/fixtures";
import { renderOperationsAt } from "../test/render";

const DETAIL_PATH = `/operations/events/${EVENT_ID}`;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetBrowserSignals();
});

function section(name: string) {
  return screen.getByRole("region", { name });
}

/** The dd that follows a dt in the overview. */
function field(label: string) {
  const term = within(section("Overview")).getByText(label, { selector: "dt" });
  const value = term.nextElementSibling;
  if (!value) throw new Error(`no value for ${label}`);
  return value;
}

describe("Event detail: the event", () => {
  it("asks for the event by its ID and shows its overview", async () => {
    const fetchMock = stubApi(() => json(detail()));

    renderOperationsAt(DETAIL_PATH);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(`Event ${EVENT_ID}`);
    await screen.findByRole("region", { name: "Overview" });
    expect(requestedPaths(fetchMock)).toEqual([`/api/delivery/events/${EVENT_ID}`]);
    expect(field("Event ID")).toHaveTextContent(EVENT_ID);
    expect(field("Endpoint")).toHaveTextContent("demo-echo7d1e5a20");
    expect(field("Received")).toHaveTextContent("2026-11-30T07:32:07.123456Z");
    expect(field("Correlation ID")).toHaveTextContent("b6f1c2d3-4e5f-4a6b-8c7d-9e0f1a2b3c4d");
    expect(field("Source IP")).toHaveTextContent("172.18.0.1");
    expect(field("Content type")).toHaveTextContent("application/json");
    expect(field("Body size")).toHaveTextContent("37 bytes");
    expect(field("Delivery")).toHaveTextContent("Succeeded1 run · 1 attempt");
    expect(field("Latest response")).toHaveTextContent("HTTP 200attempt 1 · 212 ms");
    expect(field("Body SHA-256")).toHaveTextContent(
      "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    );
  });

  it("says what is unknown instead of inventing it", async () => {
    stubApi(() =>
      json(detail({ endpointName: null, sourceIp: null, contentType: null, runs: [] })),
    );

    renderOperationsAt(DETAIL_PATH);

    await screen.findByRole("region", { name: "Overview" });
    expect(field("Endpoint")).toHaveTextContent("Name unknown");
    expect(field("Source IP")).toHaveTextContent("Unknown");
    expect(field("Content type")).toHaveTextContent("None sent");
    expect(field("Delivery")).toHaveTextContent("No run0 runs · 0 attempts");
    expect(field("Latest response")).toHaveTextContent("No attempt yet");
    expect(screen.getByText("No delivery run is recorded for this event yet.")).toBeInTheDocument();
  });

  it("shows the request's header lines in order, duplicates kept and masked values as received", async () => {
    stubApi(() => json(detail()));

    renderOperationsAt(DETAIL_PATH);

    const table = await screen.findByRole("table", { name: "Request headers" });
    const lines = within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) =>
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      );
    expect(lines).toEqual([
      ["Host", "127.0.0.1:8091"],
      ["Authorization", "Bearer ***"],
      ["Via", "1.1 proxy-a"],
      ["Via", "1.1 proxy-b"],
    ]);
    expect(screen.getByRole("button", { name: "Reveal masked values" })).toBeInTheDocument();
  });

  it.each([
    ["source=github&token=***&page=2", "source=github&token=***&page=2"],
    [null, "No query string."],
    ["", "An empty query string."],
    ["***", "Masked whole: it could not be checked safely for secrets."],
  ])("keeps the query string %j apart from the others", async (queryString, text) => {
    stubApi(() => json(detail({ queryString })));

    renderOperationsAt(DETAIL_PATH);

    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});

describe("Event detail: bodies", () => {
  it("shows a UTF-8 body as literal text, so a script in it never runs", async () => {
    const alert = vi.fn();
    vi.stubGlobal("alert", alert);
    stubApi(() =>
      json(
        detail({
          body: {
            encoding: "utf-8",
            data: '{"title":"<script>alert(1)</script><img src=x onerror=alert(2)>"}',
            size: 67,
          },
        }),
      ),
    );

    const { container } = renderOperationsAt(DETAIL_PATH);

    const body = await screen.findByRole("region", { name: "request body" });
    expect(body.textContent).toBe(
      '{"title":"<script>alert(1)</script><img src=x onerror=alert(2)>"}',
    );
    expect(container.querySelector("script, img, iframe")).toBeNull();
    expect(alert).not.toHaveBeenCalled();
    const request = screen.getByRole("region", { name: /^Request/ });
    expect(within(request).getByText("UTF-8 text")).toBeInTheDocument();
    expect(within(request).getByText("shown exactly as stored · not masked")).toBeInTheDocument();
  });

  it("shows a Base64 body as its Base64 text with the size of the stored bytes, decoding nothing", async () => {
    const png =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    stubApi(() =>
      json(detail({ contentType: "image/png", body: { encoding: "base64", data: png, size: 70 } })),
    );

    const { container } = renderOperationsAt(DETAIL_PATH);

    expect((await screen.findByRole("region", { name: "request body" })).textContent).toBe(png);
    expect(screen.getByText("Base64")).toBeInTheDocument();
    expect(screen.getByText("70 bytes stored")).toBeInTheDocument();
    expect(screen.getByText("not decoded or rendered")).toBeInTheDocument();
    expect(container.querySelector("img, object, embed")).toBeNull();
  });

  it("shows a JSON body indented on request, and raw again", async () => {
    stubApi(() =>
      json(detail({ body: { encoding: "utf-8", data: '{"id":12345678901234567890}', size: 27 } })),
    );

    renderOperationsAt(DETAIL_PATH);
    fireEvent.click(await screen.findByRole("button", { name: "Formatted" }));

    expect(section("request body").textContent).toBe('{\n  "id": 12345678901234567890\n}');
    expect(screen.getByText("indented for reading · not masked")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Formatted" }));

    expect(section("request body").textContent).toBe('{"id":12345678901234567890}');
  });

  it.each([
    [{ encoding: "base64", data: "AP+A", size: 3 }, "bin", [0, 255, 128]],
    [{ encoding: "utf-8", data: "é{", size: 3 }, "txt", [0xc3, 0xa9, 0x7b]],
  ] as const)("downloads the stored bytes of %j", async (body, extension, expected) => {
    let saved: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved = blob as Blob;
      return "blob:test-only";
    });
    vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);
    let fileName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      fileName = this.download;
    });
    stubApi(() => json(detail({ body })));

    renderOperationsAt(DETAIL_PATH);
    fireEvent.click(await screen.findByRole("button", { name: "Download" }));

    expect(fileName).toBe(`webhook-${EVENT_ID}.${extension}`);
    expect(saved?.type).toBe("application/octet-stream");
    expect([...new Uint8Array((await saved?.arrayBuffer()) ?? new ArrayBuffer(0))]).toEqual(
      expected,
    );
    vi.restoreAllMocks();
  });

  it("says when a body is empty", async () => {
    stubApi(() => json(detail({ body: { encoding: "utf-8", data: "", size: 0 } })));

    renderOperationsAt(DETAIL_PATH);

    expect(await screen.findByText("Empty: 0 bytes.")).toBeInTheDocument();
  });

  it("shows the start of a very large body, says so, and shows all of it on request", async () => {
    const data = "x".repeat(70_000);
    stubApi(() => json(detail({ body: { encoding: "utf-8", data, size: 70_000 } })));

    renderOperationsAt(DETAIL_PATH);

    const body = await screen.findByRole("region", { name: "request body" });
    expect(body.textContent).toHaveLength(65_536);
    expect(screen.getByText("Showing the first 65,536 of 70,000 characters.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy all" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show all 70,000 characters" }));

    expect(section("request body").textContent).toHaveLength(70_000);
  });
});

describe("Event detail: untrusted text (M1-7)", () => {
  const markup = "<script>alert(1)</script><img src=x onerror=alert(2)>";

  it("shows markup in header values, the query string and a response excerpt as literal text", async () => {
    const alert = vi.fn();
    vi.stubGlobal("alert", alert);
    stubApi(() =>
      json(
        detail({
          headers: [{ name: "X-Test", value: markup }],
          queryString: `q=${markup}`,
          runs: [
            run({
              attempts: [
                attempt({
                  responseHeaders: [{ name: "X-Reply", value: markup }],
                  responseExcerpt: { encoding: "utf-8", data: markup, size: 54 },
                }),
              ],
            }),
          ],
        }),
      ),
    );

    const { container } = renderOperationsAt(DETAIL_PATH);

    const table = await screen.findByRole("table", { name: "Request headers" });
    expect(within(table).getByText(markup)).toBeInTheDocument();
    expect(screen.getByText(`q=${markup}`)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Response headers"));
    fireEvent.click(screen.getByText("Response body"));
    expect(
      within(screen.getByRole("table", { name: "Response headers of attempt 1" })).getByText(
        markup,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "response body of attempt 1" }).textContent).toBe(
      markup,
    );
    expect(container.querySelector("script, img, iframe")).toBeNull();
    expect(alert).not.toHaveBeenCalled();
  });
});

describe("Event detail: revealing masked values (M1-7)", () => {
  const revealed = {
    eventId: EVENT_ID,
    headers: [
      { name: "Host", value: "127.0.0.1:8091" },
      { name: "Authorization", value: "Bearer test-only-token" },
      { name: "X-Test", value: "<script>alert(1)</script>" },
    ],
    queryString: "source=github&token=test-only-query&page=2",
    attempts: [
      {
        runId: RUN_ID,
        attemptNumber: 1,
        responseHeaders: [
          { name: "Content-Type", value: "application/json" },
          { name: "Set-Cookie", value: "s=test-only-cookie" },
        ],
      },
    ],
  };

  function requestHeaderValues() {
    const table = screen.getByRole("table", { name: "Request headers" });
    return within(table)
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent);
  }

  it("asks for nothing until the operator reveals, then shows every value unmasked, as text", async () => {
    const fetchMock = stubApi((path) => json(path.endsWith("/reveal") ? revealed : detail()));

    const { container } = renderOperationsAt(DETAIL_PATH);

    const button = await screen.findByRole("button", { name: "Reveal masked values" });
    expect(requestedPaths(fetchMock)).toEqual([`/api/delivery/events/${EVENT_ID}`]);
    fireEvent.click(button);

    await screen.findByRole("button", { name: "Hide values" });
    const call = fetchMock.mock.calls[1];
    expect(call?.[0]).toBe(`/api/delivery/events/${EVENT_ID}/reveal`);
    expect(call?.[1]?.method).toBe("POST");
    expect(call?.[1]?.body).toBeUndefined();
    expect(requestHeaderValues()).toEqual([
      "127.0.0.1:8091",
      "Bearer test-only-token",
      "<script>alert(1)</script>",
    ]);
    expect(screen.getByText("source=github&token=test-only-query&page=2")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Response headers"));
    const response = screen.getByRole("table", { name: "Response headers of attempt 1" });
    expect(within(response).getByText("Set-Cookie").nextElementSibling).toHaveTextContent(
      "s=test-only-cookie",
    );
    expect(screen.getByText("Masked values revealed")).toHaveAttribute("role", "status");
    expect(container.querySelector("script")).toBeNull();
  });

  it("hides the values again and keeps them nowhere else", async () => {
    stubApi((path) => json(path.endsWith("/reveal") ? revealed : detail()));

    renderOperationsAt(DETAIL_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Reveal masked values" }));
    fireEvent.click(await screen.findByRole("button", { name: "Hide values" }));

    expect(requestHeaderValues()).toEqual([
      "127.0.0.1:8091",
      "Bearer ***",
      "1.1 proxy-a",
      "1.1 proxy-b",
    ]);
    expect(document.body).not.toHaveTextContent("test-only");
    expect(window.location.href).not.toContain("test-only");
    expect(JSON.stringify(window.sessionStorage)).not.toContain("test-only");
    expect(JSON.stringify(window.localStorage)).not.toContain("test-only");
  });

  it("keeps the values revealed while the detail refreshes", async () => {
    const unfinished = detail({ runs: [run({ status: "IN_PROGRESS", finishedAt: null })] });
    stubApi((path) => json(path.endsWith("/reveal") ? revealed : unfinished));

    renderOperationsAt(DETAIL_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Reveal masked values" }));
    await screen.findByRole("button", { name: "Hide values" });
    await act(() => vi.advanceTimersByTimeAsync(4100));

    expect(requestHeaderValues()).toContain("Bearer test-only-token");
  });

  it("says when the reveal fails, keeps the masked values and offers Try again", async () => {
    let reveals = 0;
    stubApi((path) => {
      if (!path.endsWith("/reveal")) return json(detail());
      reveals += 1;
      return reveals === 1
        ? problem(503, "storage-unavailable", "Delivery's database is unavailable.", "corr-reveal")
        : json(revealed);
    });

    renderOperationsAt(DETAIL_PATH);

    fireEvent.click(await screen.findByRole("button", { name: "Reveal masked values" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't reveal the masked values");
    expect(alert).toHaveTextContent("corr-reveal");
    expect(requestHeaderValues()).toContain("Bearer ***");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Hide values" });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Event detail: delivery history", () => {
  const history = detail({
    runs: [
      run({
        runId: SECOND_RUN_ID,
        kind: "REPLAY",
        status: "IN_PROGRESS",
        finishedAt: null,
        attemptCount: 1,
        attempts: [
          attempt({
            finishedAt: null,
            outcome: null,
            statusCode: null,
            durationMillis: null,
            responseHeaders: null,
            responseExcerpt: null,
          }),
        ],
      }),
      run({
        status: "FAILED",
        attemptCount: 4,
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
            outcome: "HTTP_ERROR",
            statusCode: 500,
            durationMillis: 38,
            responseExcerpt: { encoding: "utf-8", data: "", size: 0 },
          }),
          attempt({
            attemptNumber: 3,
            outcome: "TIMEOUT",
            statusCode: null,
            durationMillis: 10_000,
            errorDetail: "RESPONSE_TIMEOUT",
            responseHeaders: null,
            responseExcerpt: null,
          }),
          attempt({
            attemptNumber: 4,
            outcome: "BLOCKED",
            statusCode: null,
            durationMillis: null,
            errorDetail: "HOST_NOT_ALLOWED",
            responseHeaders: null,
            responseExcerpt: null,
          }),
        ],
      }),
    ],
  });

  it("lists every run in the backend's order, each with its attempts in order", async () => {
    stubApi(() => json(history));

    renderOperationsAt(DETAIL_PATH);

    const runs = await screen.findAllByRole("heading", { level: 3, name: /^Run / });
    expect(runs.map((heading) => heading.textContent)).toEqual(["Run f1e2d3c4", "Run 7a2b91c4"]);
    const failedRun = section("Run 7a2b91c4");
    expect(
      within(failedRun)
        .getAllByRole("heading", { level: 4 })
        .map((h) => h.textContent),
    ).toEqual(["Attempt 1", "Attempt 2", "Attempt 3", "Attempt 4"]);
    expect(within(failedRun).getByText("4 attempts")).toBeInTheDocument();
    expect(within(failedRun).getByText("Failed")).toBeInTheDocument();
    expect(within(section("Run f1e2d3c4")).getByText("REPLAY")).toBeInTheDocument();
  });

  it("tells interrupted, failed and in-flight attempts apart, with codes and durations as received", async () => {
    stubApi(() => json(history));

    renderOperationsAt(DETAIL_PATH);

    const attempts = (await screen.findAllByRole("listitem")).map((item) => item.textContent);
    expect(attempts[0]).toMatch(/^Attempt 1In flightStarted .*Not finishedNo response yet$/);
    expect(attempts[1]).toMatch(
      /^Attempt 1InterruptedLEASE_EXPIREDStarted .*Finished .*Duration not recordedNo response received$/,
    );
    expect(attempts[2]).toMatch(
      /^Attempt 2HTTP errorHTTP 50038 msStarted .*Response headers.*Response body/,
    );
    expect(attempts[3]).toMatch(
      /^Attempt 3Timed out10\.0 sRESPONSE_TIMEOUTStarted .*No response received$/,
    );
    expect(attempts[4]).toMatch(
      /^Attempt 4BlockedHOST_NOT_ALLOWEDStarted .*Duration not recordedNo response received$/,
    );
  });

  it("shows a cancelled run with its reason and no attempt, and stops refreshing (M1-5)", async () => {
    const fetchMock = stubApi(() =>
      json(
        detail({
          runs: [
            run({
              status: "CANCELLED",
              cancelReason: "DESTINATION_CHANGED",
              attemptCount: 0,
              attempts: [],
            }),
          ],
        }),
      ),
    );

    renderOperationsAt(DETAIL_PATH);

    const history = await screen.findByRole("region", { name: /Delivery history/ });
    expect(within(history).getByText("Cancelled")).toBeInTheDocument();
    expect(
      within(history).getByText(
        "Cancelled before it was sent: The endpoint's destination changed.",
      ),
    ).toBeInTheDocument();
    expect(within(history).getByText("No attempt was made.")).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows a run that waits for its next attempt as Retrying, with the time, and keeps refreshing (M2-1)", async () => {
    const fetchMock = stubApi(() =>
      json(
        detail({
          runs: [
            run({
              status: "QUEUED",
              finishedAt: null,
              nextAttemptAt: "2026-11-30T07:33:07.360Z",
              attempts: [attempt({ outcome: "HTTP_ERROR", statusCode: 503 })],
            }),
          ],
        }),
      ),
    );

    renderOperationsAt(DETAIL_PATH);

    const history = await screen.findByRole("region", { name: /Delivery history/ });
    expect(within(history).getByText("Retrying")).toBeInTheDocument();
    expect(
      within(history)
        .getByText(/^Next attempt/)
        .querySelector("time"),
    ).toHaveAttribute("datetime", "2026-11-30T07:33:07.360Z");
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
  });

  it("says a run cancelled between two attempts was cancelled before its next one (M2-1)", async () => {
    stubApi(() =>
      json(detail({ runs: [run({ status: "CANCELLED", cancelReason: "ENDPOINT_DISABLED" })] })),
    );

    renderOperationsAt(DETAIL_PATH);

    expect(await screen.findByText(/^Cancelled before its next attempt: /)).toBeInTheDocument();
  });

  it("keeps an empty response body apart from no response", async () => {
    stubApi(() => json(history));

    renderOperationsAt(DETAIL_PATH);

    const second = (await screen.findAllByRole("listitem"))[2];
    if (!second) throw new Error("no attempt 2");
    fireEvent.click(within(second).getByText("Response body"));
    expect(within(second).getByText("Empty: 0 bytes.")).toBeInTheDocument();
    expect(screen.getAllByText("No response received")).toHaveLength(3);
  });

  it("shows response headers as masked lines under each attempt", async () => {
    stubApi(() => json(detail()));

    renderOperationsAt(DETAIL_PATH);

    const table = await screen.findByRole("table", {
      name: "Response headers of attempt 1",
      hidden: true,
    });
    expect(within(table).getByText("Set-Cookie").nextElementSibling).toHaveTextContent("***");
  });

  it("never shows a destination", async () => {
    stubApi(() =>
      json({ ...detail(), destination: "https://user:test-only-secret@example.com/hook" }),
    );

    renderOperationsAt(DETAIL_PATH);

    await screen.findByRole("region", { name: "Overview" });
    expect(document.body).not.toHaveTextContent("test-only-secret");
    expect(document.body).not.toHaveTextContent("example.com");
  });
});

describe("Event detail: polling", () => {
  it("refreshes every 2 seconds while the run is unfinished and stops once it has finished", async () => {
    const inProgress = detail({
      runs: [
        run({
          status: "IN_PROGRESS",
          finishedAt: null,
          attempts: [
            attempt({
              finishedAt: null,
              outcome: null,
              statusCode: null,
              durationMillis: null,
              responseHeaders: null,
              responseExcerpt: null,
            }),
          ],
        }),
      ],
    });
    const fetchMock = stubApi(
      sequence(
        () => json(inProgress),
        () => json(detail()),
      ),
    );
    renderOperationsAt(DETAIL_PATH);

    expect(
      await screen.findByText(/^Delivery unfinished · refreshing every 2 s/),
    ).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(await screen.findByText(/^Delivery finished · not refreshing/)).toBeInTheDocument();
    expect(screen.getByText("Delivery succeeded")).toHaveAttribute("role", "status");
    const callsWhenFinished = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(fetchMock.mock.calls.length).toBe(callsWhenFinished);

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBe(callsWhenFinished + 1);
    });
  });

  it("never shows the previous event's detail under another ID, and cancels the previous request", async () => {
    let releaseOther: (() => void) | undefined;
    const fetchMock = stubApi((path) =>
      path.endsWith(OTHER_EVENT_ID)
        ? new Promise((resolve) => {
            releaseOther = () => {
              resolve(json(detail({ eventId: OTHER_EVENT_ID, endpointName: "endpoint-b" })));
            };
          })
        : json(detail({ endpointName: "endpoint-a" })),
    );
    render(
      <MemoryRouter initialEntries={[DETAIL_PATH]}>
        <Link to={`/operations/events/${OTHER_EVENT_ID}`}>Go to the other event</Link>
        <Routes>
          <Route
            path="/operations/*"
            element={
              <App
                contractVersion={1}
                basePath="/operations"
                session={{ username: "t", roles: [] }}
                onUnauthorized={vi.fn()}
                telemetry={{}}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("endpoint-a", { selector: "b" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Go to the other event" }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(OTHER_EVENT_ID);
    expect(screen.queryByText("endpoint-a")).toBeNull();
    await waitFor(() => {
      expect(releaseOther).toBeDefined();
    });
    act(() => {
      releaseOther?.();
    });
    expect(await screen.findByText("endpoint-b", { selector: "b" })).toBeInTheDocument();
    expect(requestedPaths(fetchMock)).toEqual([
      `/api/delivery/events/${EVENT_ID}`,
      `/api/delivery/events/${OTHER_EVENT_ID}`,
    ]);
  });

  it("aborts an unfinished request when the user leaves the event", async () => {
    const fetchMock = stubApi((path) =>
      path.includes("?limit=")
        ? json({ nextCursor: null, events: [summary()] })
        : new Promise<Response>(() => undefined),
    );
    renderOperationsAt(DETAIL_PATH);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledOnce();
    });
    const signal = fetchMock.mock.calls[0]?.[1]?.signal;

    fireEvent.click(screen.getByRole("link", { name: "Events" }));

    await screen.findByRole("heading", { level: 1, name: "Events" });
    expect(signal?.aborted).toBe(true);
  });
});

describe("Event detail: refreshes nobody asked for", () => {
  const unfinished = () =>
    detail({ runs: [run({ status: "QUEUED", finishedAt: null, attemptCount: 0, attempts: [] })] });

  it.each(browserSignals)("refreshes an unfinished event at once when %s", async (_, signal) => {
    const fetchMock = stubApi(() => json(unfinished()));
    renderOperationsAt(DETAIL_PATH);
    await screen.findByText(/^Delivery unfinished · refreshing every 2 s/);
    const before = fetchMock.mock.calls.length;

    act(signal);

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBe(before + 1);
    });
  });

  it.each(browserSignals)(
    "does not refresh a finished event when %s, but Refresh still asks",
    async (_, signal) => {
      const fetchMock = stubApi(() => json(detail()));
      renderOperationsAt(DETAIL_PATH);
      await screen.findByText(/^Delivery finished · not refreshing/);

      act(signal);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });

      expect(fetchMock).toHaveBeenCalledOnce();

      fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
    },
  );

  it.each(
    [401, 403, 404].flatMap((status) =>
      browserSignals.map(([when, signal]) => [status, when, signal] as const),
    ),
  )("does not ask again after a %i when %s", async (status, _, signal) => {
    const fetchMock = stubApi(() => problem(status, "denied", "Denied"));
    const { onUnauthorized } = renderOperationsAt(DETAIL_PATH);
    await screen.findByRole("alert");

    act(signal);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
  });
});

describe("Event detail: refused after loading", () => {
  const MARKER = "synthetic-sensitive-marker";
  const BODY = `{"secret":"${MARKER}-body"}`;
  /** An unfinished event, so it polls, with markers in every part that holds webhook data. */
  const sensitive = () =>
    detail({
      endpointName: `${MARKER}-endpoint`,
      headers: [{ name: "X-Synthetic", value: `${MARKER}-header` }],
      queryString: `q=${MARKER}-query`,
      body: { encoding: "utf-8", data: BODY, size: BODY.length },
      runs: [run({ status: "QUEUED", finishedAt: null, attemptCount: 0, attempts: [] })],
    });

  function renderWithLinks(onUnauthorized = vi.fn()) {
    render(
      <MemoryRouter initialEntries={["/operations"]}>
        <nav>
          <Link to="/operations">All events</Link> <Link to={DETAIL_PATH}>This event</Link>
        </nav>
        <Routes>
          <Route
            path="/operations/*"
            element={
              <App
                contractVersion={1}
                basePath="/operations"
                session={{ username: "t", roles: [] }}
                onUnauthorized={onUnauthorized}
                telemetry={{}}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    return onUnauthorized;
  }

  it.each([
    [401, "Sign-in required"],
    [403, "You don't have permission to view this event"],
  ])(
    "takes the event off the screen when a refresh gets a %i, and keeps the refusal",
    async (status, title) => {
      const fetchMock = stubApi(
        sequence(
          () => json(sensitive()),
          () => problem(status, "denied", "Denied"),
        ),
      );
      const { onUnauthorized } = renderOperationsAt(DETAIL_PATH);
      expect(await screen.findByText(`${MARKER}-endpoint`, { selector: "b" })).toBeInTheDocument();
      expect(document.body).toHaveTextContent(`${MARKER}-body`);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      expect(document.body).not.toHaveTextContent(MARKER);
      expect(screen.queryByRole("region", { name: "Overview" })).toBeNull();
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent(title);
      expect(within(alert).getByRole("link", { name: "Back to events" })).toBeInTheDocument();
      expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("alert")).toHaveTextContent(title);
    },
  );

  it.each([401, 403])(
    "never shows denied data again when the user comes back to a screen after a %i",
    async (status) => {
      let answer: "allow" | "refuse" | "hang" = "allow";
      const fetchMock = stubApi((path) => {
        if (answer === "refuse") return problem(status, "denied", "Denied");
        if (answer === "hang") return new Promise<Response>(() => undefined);
        return path.includes("?limit=")
          ? json({ nextCursor: null, events: [summary({ endpointName: `${MARKER}-list` })] })
          : json(sensitive());
      });
      const onUnauthorized = renderWithLinks();
      await screen.findByText(`${MARKER}-list`);
      fireEvent.click(screen.getByRole("link", { name: "This event" }));
      await screen.findByText(`${MARKER}-endpoint`, { selector: "b" });
      fireEvent.click(screen.getByRole("link", { name: "All events" }));
      await screen.findByText(`${MARKER}-list`);

      // The list's next poll is refused: what Operations holds is now denied, the event's detail included.
      answer = "refuse";
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await waitFor(() => {
        expect(document.body).not.toHaveTextContent(MARKER);
      });
      expect(screen.getByRole("alert")).toBeInTheDocument();

      // Back to the event, then to the list, while the API has not answered yet.
      answer = "hang";
      const callsBefore = fetchMock.mock.calls.length;
      fireEvent.click(screen.getByRole("link", { name: "This event" }));
      expect(screen.getByText("Loading the event")).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(MARKER);
      fireEvent.click(screen.getByRole("link", { name: "All events" }));
      expect(screen.getByRole("table", { name: "Loading events" })).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(MARKER);
      await waitFor(() => {
        expect(fetchMock.mock.calls.length).toBe(callsBefore + 2);
      });
      expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    },
  );

  it.each([
    ["a 5xx", () => problem(503, "storage-unavailable", "Delivery's database is not reachable.")],
    ["no answer", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("keeps the event on screen when a refresh gets %s", async (_, failure) => {
    stubApi(sequence(() => json(sensitive()), failure));
    renderOperationsAt(DETAIL_PATH);
    await screen.findByText(`${MARKER}-endpoint`, { selector: "b" });

    // The next poll, then its two retries (500 ms and 1 s apart).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000 + 500 + 1000 + 100);
    });

    expect(await screen.findByText("Couldn't refresh this event")).toBeInTheDocument();
    expect(screen.getByText(`${MARKER}-endpoint`, { selector: "b" })).toBeInTheDocument();
  });
});

describe("Event detail: errors and navigation", () => {
  it("shows an unknown event as not found, with its correlation ID and a way back, without retrying", async () => {
    const fetchMock = stubApi(() =>
      problem(404, "event-not-found", "No event with this ID is stored.", "corr-404"),
    );

    renderOperationsAt(DETAIL_PATH);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Event not found");
    expect(alert).toHaveTextContent("No event with this ID is stored.");
    expect(alert).toHaveTextContent("urn:hookferry:problem:event-not-found");
    expect(alert).toHaveTextContent("Correlation ID corr-404");
    expect(within(alert).getByRole("link", { name: "Back to events" })).toHaveAttribute(
      "href",
      "/operations",
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("refuses an ID that is not a UUID without asking the API", () => {
    const fetchMock = stubApi(() => json(detail()));

    renderOperationsAt("/operations/events/123");

    expect(screen.getByRole("alert")).toHaveTextContent("This isn't a valid event ID");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the API's 400 as an invalid ID", async () => {
    stubApi(() => problem(400, "invalid-event-id", "The event ID must be a UUID."));

    renderOperationsAt(DETAIL_PATH);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This isn't a valid event ID");
    expect(alert).toHaveTextContent("HTTP 400 · urn:hookferry:problem:invalid-event-id");
  });

  it("offers Try again after a server error", async () => {
    stubApi(
      sequence(
        () => problem(500, "internal-server-error", "The server could not answer."),
        () => problem(500, "internal-server-error", "The server could not answer."),
        () => problem(500, "internal-server-error", "The server could not answer."),
        () => json(detail()),
      ),
    );
    renderOperationsAt(DETAIL_PATH);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load this event");
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("region", { name: "Overview" })).toBeInTheDocument();
  });

  it("moves focus to the event's heading when opened from the list", async () => {
    stubApi((path) =>
      path.includes("?limit=") ? json({ nextCursor: null, events: [summary()] }) : json(detail()),
    );
    renderOperationsAt("/operations");

    fireEvent.click(await screen.findByRole("link", { name: EVENT_ID }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });
});
