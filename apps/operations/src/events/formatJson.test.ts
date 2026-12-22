import { describe, expect, it } from "vitest";
import { formatJson } from "./formatJson";

describe("formatJson", () => {
  it("indents objects and arrays, and keeps empty ones on one line", () => {
    const value = { a: [1, { b: null }], c: {}, d: [], e: "x: {y}, [z]" };

    expect(formatJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
  });

  it("keeps large numbers, escapes and duplicate keys as received", () => {
    expect(formatJson('{"n":12345678901234567890,"s":"\\u00e9\\"","n":1.0}')).toBe(
      '{\n  "n": 12345678901234567890,\n  "s": "\\u00e9\\"",\n  "n": 1.0\n}',
    );
  });

  it.each(["", "text", "42", '"x"', '{"a":', "{a:1}", "<a/>"])("leaves %j raw", (text) => {
    expect(formatJson(text)).toBeNull();
  });

  it("leaves very deep or very long JSON raw", () => {
    expect(formatJson("[".repeat(33) + "]".repeat(33))).toBeNull();
    expect(formatJson(`["${"x".repeat(1_048_576)}"]`)).toBeNull();
  });
});
