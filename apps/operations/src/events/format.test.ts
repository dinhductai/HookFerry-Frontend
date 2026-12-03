import { describe, expect, it } from "vitest";
import {
  formatByteCount,
  formatBytes,
  formatClockTime,
  formatDuration,
  formatFullTime,
  formatListTime,
  formatPreciseTime,
  shortId,
} from "./format";

describe("byte sizes", () => {
  it.each([
    [0, "0 B"],
    [842, "842 B"],
    [1023, "1023 B"],
    [1024, "1.0 KiB"],
    [1234, "1.2 KiB"],
    [16_384, "16.0 KiB"],
    [3_612_004, "3.4 MiB"],
    [12_582_912, "12.0 MiB"],
    [5 * 1024 ** 3, "5.0 GiB"],
  ])("formats %i as %s", (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });

  it("counts exact bytes with grouping and the right noun", () => {
    expect(formatByteCount(0)).toBe("0 bytes");
    expect(formatByteCount(1)).toBe("1 byte");
    expect(formatByteCount(1234)).toBe("1,234 bytes");
  });
});

describe("durations", () => {
  it.each([
    [0, "0 ms"],
    [212, "212 ms"],
    [999, "999 ms"],
    [1000, "1.0 s"],
    [1400, "1.4 s"],
    [10_000, "10.0 s"],
    [123_000, "2 min 3 s"],
  ])("formats %i ms as %s", (millis, text) => {
    expect(formatDuration(millis)).toBe(text);
  });
});

describe("times", () => {
  const instant = "2026-11-30T07:32:07.123456Z";

  it("formats list, full, precise and clock times in the given time zone", () => {
    expect(formatListTime(instant, "Asia/Ho_Chi_Minh")).toBe("30 Nov, 14:32:07");
    expect(formatFullTime(instant, "Asia/Ho_Chi_Minh")).toBe("30 Nov 2026, 14:32:07.123");
    expect(formatPreciseTime(instant, "UTC")).toBe("30 Nov 07:32:07.123");
    expect(formatClockTime(Date.parse(instant), "UTC")).toBe("07:32:07");
  });

  it("shows a nanosecond instant to the millisecond, without rounding it up", () => {
    expect(formatFullTime("2026-11-30T07:32:07.999999999Z", "UTC")).toBe(
      "30 Nov 2026, 07:32:07.999",
    );
  });

  it("shows midnight as 00, not 24", () => {
    expect(formatListTime("2026-12-01T00:00:05Z", "UTC")).toBe("1 Dec, 00:00:05");
  });

  it("shows whole seconds with .000", () => {
    expect(formatFullTime("2026-11-30T07:32:07Z", "UTC")).toBe("30 Nov 2026, 07:32:07.000");
  });
});

describe("IDs", () => {
  it("shortens a UUID to its first eight characters", () => {
    expect(shortId("3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f")).toBe("3f2c9a1e");
  });
});
