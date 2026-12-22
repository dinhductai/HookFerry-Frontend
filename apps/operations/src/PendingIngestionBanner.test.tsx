import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatWait, STATUS_POLL_MILLIS } from "./pendingIngestion";
import { json, nothingPending, problem, sequence, stubApi } from "./test/api";
import { renderOperationsAt } from "./test/render";

const TITLE = /waiting to be forwarded/;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function waitingSince(millisAgo: number, pendingCount = 3) {
  return () =>
    json({ pendingCount, oldestPendingSince: new Date(Date.now() - millisAgo).toISOString() });
}

const noEvents = () => json({ nextCursor: null, events: [] });

describe("Pending-ingestion banner", () => {
  it("shows how many webhooks wait and how long the oldest has waited, then clears", async () => {
    const statuses = sequence(waitingSince(5 * 60_000), nothingPending);
    stubApi(noEvents, () => statuses(""));

    renderOperationsAt("/operations");

    const title = await screen.findByText("3 webhooks are waiting to be forwarded");
    const banner = title.closest('[role="status"]');
    expect(banner).not.toBeNull();
    expect(banner).toHaveTextContent("The oldest arrived 5 min ago.");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STATUS_POLL_MILLIS);
    });
    await waitFor(() => {
      expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
    });
  });

  it("stays hidden while the oldest webhook is younger than 30 seconds", async () => {
    const statuses = vi.fn(waitingSince(5_000, 1));
    stubApi(noEvents, statuses);

    renderOperationsAt("/operations");

    await waitFor(() => {
      expect(statuses).toHaveBeenCalled();
    });
    await screen.findByText(/No webhooks/i).catch(() => undefined);
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it("stays hidden when the status cannot be read", async () => {
    const statuses = vi.fn(() => problem(503, "upstream-unavailable", "Ingestion is unreachable."));
    stubApi(noEvents, statuses);

    renderOperationsAt("/operations");

    await waitFor(() => {
      expect(statuses).toHaveBeenCalled();
    });
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it("formats the wait", () => {
    expect(formatWait(45_400)).toBe("45 s");
    expect(formatWait(3 * 60_000 + 59_000)).toBe("3 min");
    expect(formatWait(125 * 60_000)).toBe("2 h 5 min");
  });
});
