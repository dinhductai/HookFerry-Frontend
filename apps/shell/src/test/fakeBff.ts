import { vi } from "vitest";

function urlOf(input: string | URL | Request): string {
  if (typeof input === "string") {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

/** What the fake BFF answers to one call: a status and an optional JSON body. */
export type FakeAnswer = { status: number; body?: unknown };

export const SIGNED_IN: FakeAnswer = {
  status: 200,
  body: { username: "operator", roles: ["hookferry-admin"] },
};
export const SIGNED_OUT: FakeAnswer = {
  status: 401,
  body: { type: "urn:hookferry:problem:unauthenticated", status: 401 },
};

/**
 * Stubs fetch as the BFF: each `METHOD /path` takes its answers in order, and repeats the last one. Any other call
 * fails the test. Returns the mock, so tests can read what was sent.
 */
export function fakeBff(routes: Record<string, FakeAnswer[]>) {
  const calls = new Map<string, number>();
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const key = `${init?.method ?? "GET"} ${urlOf(input)}`;
    const answers = routes[key];
    if (!answers || answers.length === 0) {
      return Promise.reject(new Error(`unexpected call ${key}`));
    }
    const index = calls.get(key) ?? 0;
    calls.set(key, index + 1);
    const answer = answers[Math.min(index, answers.length - 1)] as FakeAnswer;
    const contentType = answer.status >= 400 ? "application/problem+json" : "application/json";
    return Promise.resolve(
      new Response(answer.body === undefined ? null : JSON.stringify(answer.body), {
        status: answer.status,
        headers: { "Content-Type": contentType, "X-Correlation-ID": "bff-corr-1" },
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** The calls a fake BFF received, as `METHOD /path`. */
export function callsTo(fetchMock: ReturnType<typeof fakeBff>): string[] {
  return fetchMock.mock.calls.map(([input, init]) => `${init?.method ?? "GET"} ${urlOf(input)}`);
}
