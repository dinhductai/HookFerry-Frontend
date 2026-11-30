/*
 * Formatting for the event screens. The interface is in English, so numbers use English grouping and dates English
 * month names; times are in the browser's time zone (tests pass one). Nothing here invents a value: callers decide
 * what to show for null.
 */

import { parseInstant } from "@hookferry/api-client";

const numbers = new Intl.NumberFormat("en-US");

const BINARY_UNITS = ["KiB", "MiB", "GiB"] as const;

/** A byte count for tables: 842 B, 1.2 KiB, 3.4 MiB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < BINARY_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${BINARY_UNITS[unit] ?? "GiB"}`;
}

/** An exact byte count: "1,234 bytes", "1 byte". */
export function formatByteCount(bytes: number): string {
  return `${numbers.format(bytes)} ${bytes === 1 ? "byte" : "bytes"}`;
}

/** A whole number with English grouping: 3,612,004. */
export function formatCount(value: number): string {
  return numbers.format(value);
}

/** How long an attempt took: 212 ms, 1.4 s, 10.0 s, 2 min 3 s. */
export function formatDuration(millis: number): string {
  if (millis < 1000) {
    return `${String(millis)} ms`;
  }
  if (millis < 60_000) {
    return `${(millis / 1000).toFixed(1)} s`;
  }
  const minutes = Math.floor(millis / 60_000);
  const seconds = Math.round((millis % 60_000) / 1000);
  return `${String(minutes)} min ${String(seconds)} s`;
}

/** The first eight characters of a UUID, enough to tell events apart on screen. The full ID stays available. */
export function shortId(uuid: string): string {
  return uuid.slice(0, 8);
}

type TimeParts = Record<"year" | "month" | "day" | "hour" | "minute" | "second", string> & {
  fraction: string;
};

function partsOf(instant: string | number, timeZone: string | undefined): TimeParts {
  const format = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    hourCycle: "h23",
    ...(timeZone ? { timeZone } : {}),
  });
  const parts = Object.fromEntries(
    format
      .formatToParts(new Date(typeof instant === "string" ? parseInstant(instant) : instant))
      .map((part) => [part.type, part.value]),
  );
  return {
    year: parts.year ?? "",
    month: parts.month ?? "",
    day: parts.day ?? "",
    hour: parts.hour ?? "",
    minute: parts.minute ?? "",
    second: parts.second ?? "",
    fraction: parts.fractionalSecond ?? "000",
  };
}

/** For tables: "30 Nov, 14:32:07". */
export function formatListTime(instant: string, timeZone?: string): string {
  const p = partsOf(instant, timeZone);
  return `${p.day} ${p.month}, ${p.hour}:${p.minute}:${p.second}`;
}

/** For the event's own time: "30 Nov 2026, 14:32:07.123". */
export function formatFullTime(instant: string, timeZone?: string): string {
  const p = partsOf(instant, timeZone);
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}:${p.second}.${p.fraction}`;
}

/** For runs and attempts: "30 Nov 14:32:07.140". */
export function formatPreciseTime(instant: string, timeZone?: string): string {
  const p = partsOf(instant, timeZone);
  return `${p.day} ${p.month} ${p.hour}:${p.minute}:${p.second}.${p.fraction}`;
}

/** When data was last loaded: "14:32:09". */
export function formatClockTime(epochMillis: number, timeZone?: string): string {
  const p = partsOf(epochMillis, timeZone);
  return `${p.hour}:${p.minute}:${p.second}`;
}
