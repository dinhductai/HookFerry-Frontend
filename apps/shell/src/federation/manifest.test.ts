import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRemoteEntry, MANIFEST_PATH, resolveRemoteEntry } from "./manifest";

const ORIGIN = "http://127.0.0.1:8080";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveRemoteEntry", () => {
  it.each([
    ["/apps/operations/remoteEntry.js", `${ORIGIN}/apps/operations/remoteEntry.js`],
    ["/apps/operations/canary/remoteEntry.js", `${ORIGIN}/apps/operations/canary/remoteEntry.js`],
    [`${ORIGIN}/apps/operations/remoteEntry.js`, `${ORIGIN}/apps/operations/remoteEntry.js`],
    ["/apps/operations/./v2/../remoteEntry.js", `${ORIGIN}/apps/operations/remoteEntry.js`],
  ])("accepts %s as %s", (entry, expected) => {
    expect(resolveRemoteEntry("operations", entry, ORIGIN)).toBe(expected);
  });

  it.each([
    ["another origin", "https://cdn.example.com/apps/operations/remoteEntry.js"],
    ["a protocol-relative URL", "//cdn.example.com/apps/operations/remoteEntry.js"],
    ["another Mini App's prefix", "/apps/management/remoteEntry.js"],
    ["a sibling prefix", "/apps/operations-evil/remoteEntry.js"],
    ["a path outside /apps/", "/remoteEntry.js"],
    ["dot segments leaving the prefix", "/apps/operations/../management/remoteEntry.js"],
    ["encoded dot segments", "/apps/operations/%2e%2e/management/remoteEntry.js"],
    ["backslashes", "/apps/operations\\..\\management\\remoteEntry.js"],
    ["an encoded slash", "/apps/operations/..%2Fmanagement/remoteEntry.js"],
    ["another file", "/apps/operations/evil.js"],
    ["a query string", "/apps/operations/remoteEntry.js?v=2"],
    ["a fragment", "/apps/operations/remoteEntry.js#x"],
    ["a javascript: URL", "javascript:alert(1)"],
  ])("refuses %s", (_case, entry) => {
    expect(() => resolveRemoteEntry("operations", entry, ORIGIN)).toThrow(
      'the entry for "operations" must be a same-origin /apps/operations/',
    );
  });

  it.each([undefined, null, 42, "", "   "])("refuses a missing or empty entry (%s)", (entry) => {
    expect(() => resolveRemoteEntry("operations", entry, ORIGIN)).toThrow(
      'has no entry for "operations"',
    );
  });
});

describe("fetchRemoteEntry", () => {
  function stubManifest(response: Response) {
    vi.stubGlobal("location", new URL(`${ORIGIN}/operations`));
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(response));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  it("reads the manifest without any cache and returns the checked entry", async () => {
    const fetchMock = stubManifest(
      Response.json({ operations: "/apps/operations/remoteEntry.js" }),
    );

    await expect(fetchRemoteEntry("operations")).resolves.toBe(
      `${ORIGIN}/apps/operations/remoteEntry.js`,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      MANIFEST_PATH,
      expect.objectContaining({ cache: "no-store", redirect: "error" }),
    );
  });

  it("refuses a manifest that points outside the boundary", async () => {
    stubManifest(Response.json({ operations: "https://cdn.example.com/remoteEntry.js" }));

    await expect(fetchRemoteEntry("operations")).rejects.toThrow("must be a same-origin");
  });

  it("fails when the manifest is missing", async () => {
    stubManifest(new Response("Not found", { status: 404 }));

    await expect(fetchRemoteEntry("operations")).rejects.toThrow("answered HTTP 404");
  });

  it("fails when the manifest is not a JSON object", async () => {
    stubManifest(Response.json(["/apps/operations/remoteEntry.js"]));

    await expect(fetchRemoteEntry("operations")).rejects.toThrow("is not a JSON object");
  });
});
