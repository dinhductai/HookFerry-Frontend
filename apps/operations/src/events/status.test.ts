import type { EventDetail, LastAttempt, RunDetail } from "@hookferry/api-client";
import { describe, expect, it } from "vitest";
import { detailPolling, NO_RUN_POLL_LIMIT } from "./queries";
import { attemptLook, isRunFinished, lastResponse, runLook } from "./status";

const attempt = (overrides: Partial<LastAttempt>): LastAttempt => ({
  attemptNumber: 1,
  startedAt: "2026-11-30T07:32:07.140Z",
  finishedAt: "2026-11-30T07:32:07.352Z",
  outcome: "SUCCEEDED",
  statusCode: 200,
  durationMillis: 212,
  ...overrides,
});

describe("run statuses", () => {
  it.each([
    ["QUEUED", "Queued", "neutral"],
    ["IN_PROGRESS", "In progress", "info"],
    ["SUCCEEDED", "Succeeded", "success"],
    ["FAILED", "Failed", "danger"],
    ["EXHAUSTED", "Exhausted", "danger"],
    ["CANCELLED", "Cancelled", "neutral"],
  ] as const)("shows %s as %s with the %s tone", (status, label, tone) => {
    expect(runLook({ status, attemptCount: 0 })).toMatchObject({ label, tone });
  });

  it("shows an event without a run as No run, inferring nothing", () => {
    expect(runLook(undefined)).toMatchObject({ label: "No run", tone: "neutral" });
  });

  it("shows a queued run that was already attempted as Retrying", () => {
    expect(runLook({ status: "QUEUED", attemptCount: 1 })).toMatchObject({
      label: "Retrying",
      tone: "warning",
    });
    expect(runLook({ status: "FAILED", attemptCount: 1 })).toMatchObject({ label: "Failed" });
  });

  it("treats every status but Queued and In progress as finished", () => {
    expect(
      ["QUEUED", "IN_PROGRESS", "SUCCEEDED", "FAILED", "EXHAUSTED", "CANCELLED"].map((s) =>
        isRunFinished(s as RunDetail["status"]),
      ),
    ).toEqual([false, false, true, true, true, true]);
  });
});

describe("attempt outcomes", () => {
  it.each([
    ["SUCCEEDED", "Succeeded", "success"],
    ["HTTP_ERROR", "HTTP error", "danger"],
    ["TIMEOUT", "Timed out", "danger"],
    ["CONNECTION_ERROR", "Connection error", "danger"],
    ["BLOCKED", "Blocked", "danger"],
    ["INTERRUPTED", "Interrupted", "warning"],
    [null, "In flight", "info"],
  ] as const)("shows %s as %s with the %s tone", (outcome, label, tone) => {
    expect(attemptLook(outcome)).toMatchObject({ label, tone });
  });
});

describe("last response", () => {
  it("shows the status code alone when a response arrived, whatever it was", () => {
    expect(lastResponse(attempt({ statusCode: 500, outcome: "HTTP_ERROR" }))).toEqual({
      text: "500",
      isStatusCode: true,
    });
    expect(lastResponse(attempt({}))).toEqual({ text: "200", isStatusCode: true });
  });

  it("shows what happened when no response arrived", () => {
    expect(lastResponse(attempt({ statusCode: null, outcome: "TIMEOUT" })).text).toBe("Timed out");
    expect(lastResponse(attempt({ statusCode: null, outcome: "BLOCKED" })).text).toBe("Blocked");
    expect(lastResponse(attempt({ statusCode: null, outcome: "INTERRUPTED" })).text).toBe(
      "Interrupted",
    );
  });

  it("says an unfinished attempt is in flight, and shows a dash before the first attempt", () => {
    expect(lastResponse(attempt({ statusCode: null, outcome: null, finishedAt: null })).text).toBe(
      "In flight",
    );
    expect(lastResponse(null)).toEqual({
      text: "—",
      isStatusCode: false,
      description: "No attempt yet",
    });
  });
});

describe("detail polling", () => {
  const run = (status: RunDetail["status"]): RunDetail => ({
    runId: "7a2b91c4-0d1e-4f2a-9b3c-4d5e6f708192",
    kind: "INITIAL",
    status,
    cancelReason: status === "CANCELLED" ? "ENDPOINT_DISABLED" : null,
    attemptCount: 0,
    nextAttemptAt: null,
    createdAt: "2026-11-30T07:32:07.130Z",
    finishedAt: null,
    attempts: [],
  });
  const event = (runs: RunDetail[]) => ({ runs }) as EventDetail;

  it("keeps polling while any run is queued or in progress", () => {
    expect(detailPolling(event([run("QUEUED")]), 1)).toBe("polling");
    expect(detailPolling(event([run("IN_PROGRESS")]), 1)).toBe("polling");
    expect(detailPolling(event([run("SUCCEEDED"), run("IN_PROGRESS")]), 1)).toBe("polling");
  });

  it("stops once every run has succeeded or failed", () => {
    expect(detailPolling(event([run("SUCCEEDED")]), 1)).toBe("finished");
    expect(detailPolling(event([run("FAILED"), run("SUCCEEDED")]), 1)).toBe("finished");
    expect(detailPolling(event([run("CANCELLED")]), 1)).toBe("finished");
  });

  it("polls an event with no run a limited number of times", () => {
    expect(detailPolling(event([]), NO_RUN_POLL_LIMIT - 1)).toBe("polling");
    expect(detailPolling(event([]), NO_RUN_POLL_LIMIT)).toBe("no-run");
  });
});
