import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSession, safeReturnTo, signInUrl, signOut } from "./session";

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

describe("getSession", () => {
  it("returns the username and roles, and drops anything else the BFF might add", async () => {
    const fetchMock = stubFetch(
      Response.json({ username: "operator", roles: ["hookferry-admin"], expiresAt: "x" }),
    );

    const result = await getSession();

    expect(result).toEqual({
      ok: true,
      data: { username: "operator", roles: ["hookferry-admin"] },
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/session");
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("GET");
  });

  it("reports a session view without roles as a broken contract", async () => {
    stubFetch(Response.json({ username: "operator" }));

    const result = await getSession();

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", message: expect.stringContaining("$.roles") as string },
    });
  });

  it("returns the 401 without a session as an http error", async () => {
    stubFetch(new Response(null, { status: 401 }));

    expect(await getSession()).toMatchObject({ ok: false, error: { kind: "http", status: 401 } });
  });
});

describe("signOut", () => {
  it("POSTs the sign-out and says whether Keycloak's session ended too", async () => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=t1" });
    const fetchMock = stubFetch(Response.json({ providerSignedOut: false }));

    const result = await signOut();

    expect(result).toEqual({ ok: true, data: { providerSignedOut: false } });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/logout");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { "X-XSRF-TOKEN": "t1" },
    });
  });

  it("reports an answer without providerSignedOut as a broken contract", async () => {
    vi.stubGlobal("document", { cookie: "XSRF-TOKEN=t1" });
    stubFetch(Response.json({ providerSignedOut: "yes" }));

    expect(await signOut()).toMatchObject({ ok: false, error: { kind: "invalid-response" } });
  });
});

describe("safeReturnTo and signInUrl", () => {
  it.each([
    "/",
    "/operations",
    "/operations/events/7f1c?view=runs#attempts",
    "/operations/a%20b",
    `/${"a".repeat(511)}`,
    "/apis",
    "/authors",
    "/loginhelp",
  ])("keeps the dashboard path %s", (path) => {
    expect(safeReturnTo(path)).toBe(path);
  });

  it.each([
    ["empty", ""],
    ["relative", "operations"],
    ["protocol-relative", "//evil.example/x"],
    ["absolute", "http://evil.example/"],
    ["with a backslash", "/\\evil.example"],
    ["with a space", "/operations/a b"],
    ["not ASCII", "/opérations"],
    ["too long", `/${"a".repeat(512)}`],
    ["the BFF's", "/api/auth/login"],
    ["the BFF's prefix itself", "/api"],
    ["Keycloak's", "/AUTH/realms/hookferry"],
    ["the sign-in page", "/login?error=sign-in-failed"],
    ["under the sign-in page", "/login/x"],
  ])("makes a %s path /", (_, path) => {
    expect(safeReturnTo(path)).toBe("/");
  });

  it("builds the BFF's sign-in path with the place to return to, encoded", () => {
    expect(signInUrl("/operations/events/7?a=1&b=2")).toBe(
      "/api/auth/login?returnTo=%2Foperations%2Fevents%2F7%3Fa%3D1%26b%3D2",
    );
    expect(signInUrl("//evil.example")).toBe("/api/auth/login?returnTo=%2F");
  });
});
