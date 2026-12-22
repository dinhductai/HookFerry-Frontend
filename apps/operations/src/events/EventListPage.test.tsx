import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, networkFailure, problem, requestedPaths, sequence, stubApi } from "../test/api";
import { browserSignals, resetBrowserSignals } from "../test/browser";
import { EVENT_ID, OTHER_EVENT_ID, lastAttempt, summary } from "../test/fixtures";
import { renderOperationsAt } from "../test/render";

const LIST_PATH = "/api/delivery/events?limit=50";

beforeEach(() => {
  // Fake timers that still advance with real time, so Testing Library's waitFor keeps working.
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetBrowserSignals();
});

function rows() {
  return within(screen.getByRole("table")).getAllByRole("row").slice(1);
}

describe("Events list: loading, data and empty states", () => {
  it("shows the table's shape while loading, then the events in the backend's order", async () => {
    let release: (() => void) | undefined;
    const fetchMock = stubApi(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve(
              json({ nextCursor: null, events: [summary({ eventId: OTHER_EVENT_ID }), summary()] }),
            );
          };
        }),
    );

    renderOperationsAt("/operations");

    expect(screen.getByRole("table", { name: "Loading events" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await waitFor(() => {
      expect(release).toBeDefined();
    });
    act(() => {
      release?.();
    });

    expect(
      await screen.findByRole("table", { name: "Latest webhook events, newest first" }),
    ).toBeInTheDocument();
    expect(rows().map((row) => within(row).getAllByRole("link")[0]?.textContent)).toEqual([
      OTHER_EVENT_ID,
      EVENT_ID,
    ]);
    expect(requestedPaths(fetchMock)).toEqual([LIST_PATH]);
    expect(screen.getByText("2 events shown")).toBeInTheDocument();
  });

  it("shows every delivery state as text, and the HTTP status apart from it", async () => {
    stubApi(() =>
      json({
        nextCursor: null,
        events: [
          summary({ eventId: "00000000-0000-4000-8000-000000000001" }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000002",
            latestRun: {
              runId: OTHER_EVENT_ID,
              kind: "INITIAL",
              status: "FAILED",
              cancelReason: null,
              attemptCount: 1,
              nextAttemptAt: null,
              lastAttempt: lastAttempt({ outcome: "HTTP_ERROR", statusCode: 500 }),
            },
          }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000003",
            latestRun: {
              runId: OTHER_EVENT_ID,
              kind: "INITIAL",
              status: "IN_PROGRESS",
              cancelReason: null,
              attemptCount: 1,
              nextAttemptAt: null,
              lastAttempt: lastAttempt({
                outcome: null,
                statusCode: null,
                finishedAt: null,
                durationMillis: null,
              }),
            },
          }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000004",
            latestRun: {
              runId: OTHER_EVENT_ID,
              kind: "INITIAL",
              status: "QUEUED",
              cancelReason: null,
              attemptCount: 0,
              nextAttemptAt: null,
              lastAttempt: null,
            },
          }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000005",
            latestRun: {
              runId: OTHER_EVENT_ID,
              kind: "INITIAL",
              status: "FAILED",
              cancelReason: null,
              attemptCount: 1,
              nextAttemptAt: null,
              lastAttempt: lastAttempt({ outcome: "TIMEOUT", statusCode: null }),
            },
          }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000007",
            latestRun: {
              runId: OTHER_EVENT_ID,
              kind: "INITIAL",
              status: "CANCELLED",
              cancelReason: "ENDPOINT_DISABLED",
              attemptCount: 0,
              nextAttemptAt: null,
              lastAttempt: null,
            },
          }),
          summary({
            eventId: "00000000-0000-4000-8000-000000000006",
            latestRun: null,
            endpointName: null,
            contentType: null,
            bodySize: 0,
          }),
        ],
      }),
    );

    renderOperationsAt("/operations");

    await screen.findByRole("table", { name: "Latest webhook events, newest first" });
    const cells = rows().map((row) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    );
    expect(cells.map((row) => [row[0], row[6], row[7], row[8]])).toEqual([
      ["Succeeded", "1", "200", "212 ms"],
      ["Failed", "1", "500", "212 ms"],
      ["In progress", "1", "In flight", "—Not measured"],
      ["Queued", "0", "—No attempt yet", "—Not measured"],
      ["Failed", "1", "Timed out", "212 ms"],
      ["Cancelled", "0", "—No attempt yet", "—Not measured"],
      ["No run", "—No run", "—No attempt yet", "—Not measured"],
    ]);
    expect(cells[6]?.[2]).toBe("Name unknown · 7d1e5a20");
    expect(cells[6]?.[4]).toBe("—None");
    expect(cells[6]?.[5]).toBe("0 B");
    expect(cells[0]?.[5]).toBe("1.2 KiB");
  });

  it("gives each row a link to its event and a button that copies the full ID", async () => {
    stubApi(() => json({ nextCursor: null, events: [summary()] }));

    renderOperationsAt("/operations");

    const link = await screen.findByRole("link", { name: EVENT_ID });
    expect(link).toHaveAttribute("href", `/operations/events/${EVENT_ID}`);
    expect(link).toHaveTextContent(EVENT_ID);
    expect(screen.getByRole("button", { name: "Copy event ID 3f2c9a1e" })).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByText("3f2c9a1e")).toBeVisible();
  });

  it("renders untrusted names and types as text", async () => {
    stubApi(() =>
      json({
        nextCursor: null,
        events: [
          summary({ endpointName: "<img src=x onerror=alert(1)>", contentType: "<b>bold</b>" }),
        ],
      }),
    );

    const { container } = renderOperationsAt("/operations");

    expect(await screen.findByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(screen.getByText("<b>bold</b>")).toBeInTheDocument();
    expect(container.querySelector("img, b")).toBeNull();
  });

  it("opens the older page from its cursor, and goes back to the newest", async () => {
    const older = "test_only-cursor";
    const fetchMock = stubApi((path) =>
      path.includes("before=")
        ? json({ nextCursor: null, events: [summary({ eventId: OTHER_EVENT_ID })] })
        : json({ nextCursor: older, events: [summary()] }),
    );

    renderOperationsAt("/operations");
    fireEvent.click(await screen.findByRole("link", { name: "Older events" }));

    expect(await screen.findByRole("link", { name: OTHER_EVENT_ID })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: EVENT_ID })).toBeNull();
    expect(screen.queryByRole("link", { name: "Older events" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Events" })).toHaveFocus();
    expect(requestedPaths(fetchMock)).toContain(`${LIST_PATH}&before=${older}`);

    fireEvent.click(screen.getByRole("link", { name: "Newest events" }));

    expect(await screen.findByRole("link", { name: EVENT_ID })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Newest events" })).toBeNull();
  });

  it("says there are no events yet when the list is empty", async () => {
    stubApi(() => json({ nextCursor: null, events: [] }));

    renderOperationsAt("/operations");

    expect(await screen.findByRole("heading", { name: "No events yet" })).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("Events list: polling", () => {
  it("refreshes every 2 seconds, adds new events at the top and announces them once", async () => {
    const fetchMock = stubApi(
      sequence(
        () => json({ nextCursor: null, events: [summary()] }),
        () => json({ nextCursor: null, events: [summary({ eventId: OTHER_EVENT_ID }), summary()] }),
      ),
    );
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(await screen.findByRole("link", { name: OTHER_EVENT_ID })).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/^1 new event at \d\d:\d\d:\d\d$/)).toHaveAttribute("role", "status");
  });

  it("passes an abort signal with every request", async () => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [] }));

    renderOperationsAt("/operations");

    await screen.findByRole("heading", { name: "No events yet" });
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("stops polling while paused and resumes when asked", async () => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });

    fireEvent.click(screen.getByRole("button", { name: "Pause updates" }));
    const callsWhenPaused = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(fetchMock.mock.calls.length).toBe(callsWhenPaused);
    expect(screen.getByText(/^Paused/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Resume updates" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsWhenPaused);
  });

  it("refreshes at once when updates resume, not a poll interval later", async () => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });
    fireEvent.click(screen.getByRole("button", { name: "Pause updates" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    const callsWhenPaused = fetchMock.mock.calls.length;

    fireEvent.click(screen.getByRole("button", { name: "Resume updates" }));

    // Well before the next 2-second poll: waitFor gives up after 1 s.
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBe(callsWhenPaused + 1);
    });
    expect(screen.getByText(/^Live · refreshes every 2 s/)).toBeInTheDocument();
  });

  it("does not poll while the browser tab is in the background", async () => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });

    act(() => {
      focusManager.setFocused(false);
    });
    const callsWhenHidden = fetchMock.mock.calls.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(fetchMock.mock.calls.length).toBe(callsWhenHidden);
  });

  it("refreshes at once on Refresh", async () => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });
    const before = fetchMock.mock.calls.length;

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBe(before + 1);
    });
  });

  it("calls the list out of date while a refresh gets no answer, before anything has failed", async () => {
    stubApi(
      sequence(
        () => json({ nextCursor: null, events: [summary()] }),
        () => new Promise<Response>(() => undefined),
      ),
    );
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });
    expect(screen.getByText(/^Live · refreshes every 2 s/)).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(7000);
    });

    expect(screen.getByText("Out of date ·").parentElement?.textContent).toMatch(
      /^Out of date · waiting for an answer · last updated \d\d:\d\d:\d\d$/,
    );
    expect(screen.getByRole("link", { name: EVENT_ID })).toBeInTheDocument();
  });

  it("keeps the last list on screen when a refresh fails, and says it is out of date", async () => {
    stubApi(sequence(() => json({ nextCursor: null, events: [summary()] }), networkFailure));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });

    // The next poll, then its two retries (500 ms and 1 s apart).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000 + 500 + 1000 + 100);
    });

    expect(await screen.findByText("Couldn't refresh events")).toBeInTheDocument();
    expect(screen.getByText(/^The list below is from .* may be out of date\./)).toBeInTheDocument();
    expect(screen.getByText("Out of date ·")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: EVENT_ID })).toBeInTheDocument();
    expect(
      screen.getByText("Couldn't refresh events. The list may be out of date."),
    ).toHaveAttribute("role", "status");
  });
});

describe("Events list: refreshes nobody asked for", () => {
  it.each(browserSignals)("refreshes a live list at once when %s", async (_, signal) => {
    const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });
    const before = fetchMock.mock.calls.length;

    act(signal);

    // Well before the next 2-second poll: waitFor gives up after 1 s.
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBe(before + 1);
    });
  });

  it.each(browserSignals)(
    "does not refresh a paused list when %s, and still resumes at once",
    async (_, signal) => {
      const fetchMock = stubApi(() => json({ nextCursor: null, events: [summary()] }));
      renderOperationsAt("/operations");
      await screen.findByRole("link", { name: EVENT_ID });
      fireEvent.click(screen.getByRole("button", { name: "Pause updates" }));
      const callsWhenPaused = fetchMock.mock.calls.length;

      act(signal);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });

      expect(fetchMock.mock.calls.length).toBe(callsWhenPaused);
      expect(screen.getByText(/^Paused/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Resume updates" }));
      await waitFor(() => {
        expect(fetchMock.mock.calls.length).toBe(callsWhenPaused + 1);
      });
    },
  );

  it.each(
    [401, 403].flatMap((status) =>
      browserSignals.map(([when, signal]) => [status, when, signal] as const),
    ),
  )("does not ask again after a %i when %s, but Refresh still asks", async (status, _, signal) => {
    const fetchMock = stubApi(() => problem(status, "denied", "Denied"));
    const { onUnauthorized } = renderOperationsAt("/operations");
    await screen.findByRole("alert");

    act(signal);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });

    expect(fetchMock).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
  });
});

describe("Events list: refused after loading", () => {
  const MARKER = "synthetic-sensitive-marker";

  it.each([
    [401, "Sign-in required"],
    [403, "You don't have permission to view events"],
  ])(
    "takes the events off the screen when a refresh gets a %i, and keeps the refusal",
    async (status, title) => {
      const fetchMock = stubApi(
        sequence(
          () =>
            json({
              nextCursor: null,
              events: [summary({ endpointName: MARKER, contentType: `${MARKER}/type` })],
            }),
          () => problem(status, "denied", "Denied"),
        ),
      );
      const { onUnauthorized } = renderOperationsAt("/operations");
      expect(await screen.findByText(MARKER)).toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });

      expect(document.body).not.toHaveTextContent(MARKER);
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.getByRole("alert")).toHaveTextContent(title);
      expect(screen.getByText(/^Not refreshing/)).toBeInTheDocument();
      expect(screen.queryByText(/^Live/)).toBeNull();
      expect(onUnauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);

      // No request follows by itself, and the refusal stays on screen.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByRole("alert")).toHaveTextContent(title);
    },
  );

  it("keeps the last list on screen when a refresh gets a 5xx", async () => {
    stubApi(
      sequence(
        () => json({ nextCursor: null, events: [summary()] }),
        () => problem(503, "storage-unavailable", "Delivery's database is not reachable."),
      ),
    );
    renderOperationsAt("/operations");
    await screen.findByRole("link", { name: EVENT_ID });

    // The next poll, then its two retries (500 ms and 1 s apart).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000 + 500 + 1000 + 100);
    });

    expect(await screen.findByText("Couldn't refresh events")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: EVENT_ID })).toBeInTheDocument();
  });
});

describe("Events list: errors", () => {
  it("shows a failed first load with the Problem detail, type and correlation ID, and tries again", async () => {
    const fetchMock = stubApi(
      sequence(
        () =>
          problem(503, "storage-unavailable", "Delivery's database is not reachable.", "corr-503"),
        () =>
          problem(503, "storage-unavailable", "Delivery's database is not reachable.", "corr-503"),
        () =>
          problem(503, "storage-unavailable", "Delivery's database is not reachable.", "corr-503"),
        () => json({ nextCursor: null, events: [summary()] }),
      ),
    );
    renderOperationsAt("/operations");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    const alert = await screen.findByRole("alert");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(alert).toHaveTextContent("Couldn't load events");
    expect(alert).toHaveTextContent("Delivery's database is not reachable.");
    expect(alert).toHaveTextContent("HTTP 503 · urn:hookferry:problem:storage-unavailable");
    expect(alert).toHaveTextContent("Correlation ID corr-503");

    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("link", { name: EVENT_ID })).toBeInTheDocument();
  });

  it("does not retry a 403 and shows a permission message", async () => {
    const fetchMock = stubApi(() => problem(403, "forbidden", "Forbidden"));

    renderOperationsAt("/operations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You don't have permission to view events",
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("calls onUnauthorized once on a 401 and stops polling", async () => {
    const fetchMock = stubApi(() => problem(401, "unauthorized", "Unauthorized"));

    const { onUnauthorized } = renderOperationsAt("/operations");

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in required");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("refuses a response that does not match the contract, without showing it", async () => {
    stubApi(() =>
      json({ nextCursor: null, events: [{ eventId: "not-a-uuid", secret: "test-only-marker" }] }),
    );

    renderOperationsAt("/operations");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("HookFerry returned a response this page doesn't understand.");
    expect(document.body).not.toHaveTextContent("test-only-marker");
  });

  it("shows a fixed sentence for an unexpected redirect", async () => {
    stubApi(
      () => new Response(null, { status: 302, headers: { Location: "https://example.com/login" } }),
    );

    renderOperationsAt("/operations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "HookFerry answered with an unexpected redirect.",
    );
    expect(document.body).not.toHaveTextContent("example.com");
  });
});
