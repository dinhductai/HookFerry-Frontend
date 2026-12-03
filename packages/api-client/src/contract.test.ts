import { describe, expect, it } from "vitest";
import { ContractViolation, parseInstant, timestamp } from "./contract";

describe("parseInstant", () => {
  it.each([
    ["2026-11-30T07:32:07Z", Date.UTC(2026, 10, 30, 7, 32, 7, 0)],
    ["2026-11-30T07:32:07.1Z", Date.UTC(2026, 10, 30, 7, 32, 7, 100)],
    ["2026-11-30T07:32:07.123Z", Date.UTC(2026, 10, 30, 7, 32, 7, 123)],
    ["2026-11-30T07:32:07.123456Z", Date.UTC(2026, 10, 30, 7, 32, 7, 123)],
    ["2026-11-30T07:32:07.123999999Z", Date.UTC(2026, 10, 30, 7, 32, 7, 123)],
  ])("reads %s to the millisecond, cutting finer digits", (text, millis) => {
    expect(parseInstant(text)).toBe(millis);
  });

  it("passes the parser only the millisecond form ECMAScript defines", () => {
    // Engines may differ on other precisions; the cut makes every engine see the same, standard text.
    expect(parseInstant("2026-11-30T07:32:07.123456Z")).toBe(
      Date.parse("2026-11-30T07:32:07.123Z"),
    );
  });

  it("returns NaN for text that is no instant", () => {
    expect(parseInstant("2026-13-40T07:32:07.123456Z")).toBeNaN();
    expect(parseInstant("yesterday")).toBeNaN();
  });
});

describe("timestamp validator", () => {
  it("accepts the backend's microsecond and nanosecond instants unchanged", () => {
    expect(timestamp("2026-11-30T07:32:07.123456Z", "$.receivedAt")).toBe(
      "2026-11-30T07:32:07.123456Z",
    );
    expect(timestamp("2026-11-30T07:32:07.123456789Z", "$.receivedAt")).toBe(
      "2026-11-30T07:32:07.123456789Z",
    );
  });

  it("refuses an instant that cannot exist, naming the field", () => {
    expect(() => timestamp("2026-02-30T25:00:00.000001Z", "$.receivedAt")).toThrow(
      new ContractViolation("$.receivedAt", "a valid timestamp"),
    );
  });
});
