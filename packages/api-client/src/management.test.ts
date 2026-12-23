import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  changeEndpoint,
  createEndpoint,
  createProject,
  deleteEndpoint,
  deleteProject,
  editEndpoint,
  getEndpoint,
  isVersionMismatch,
  listEndpoints,
  listProjects,
  problemType,
  renameProject,
  type Endpoint,
  type Project,
} from "./index";

const PROJECT_ID = "3f0e8a4c-5b6d-4e7f-8a9b-0c1d2e3f4a5b";
const ENDPOINT_ID = "7d1e5a20-1b2c-4d3e-8f4a-5b6c7d8e9f01";
const TOKEN = "q8Zx3VbN-mK_7rT2yW9pLcF4hJ6sD1aE0uG5iO3nB2v";

const project = (overrides: Record<string, unknown> = {}): Project => ({
  id: PROJECT_ID,
  name: "Shop",
  version: 2,
  createdAt: "2026-12-15T09:00:00.123456Z",
  ...overrides,
});

const endpoint = (overrides: Record<string, unknown> = {}): Endpoint => ({
  id: ENDPOINT_ID,
  projectId: PROJECT_ID,
  name: "Orders",
  sourceType: "GENERIC",
  status: "ACTIVE",
  ingestToken: TOKEN,
  destinationHost: "echo:8080",
  destination: "http://echo:8080/…",
  maxAttempts: 7,
  timeoutSeconds: 10,
  maxConcurrentAttempts: 5,
  version: 3,
  ...overrides,
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(response));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sent(fetchMock: ReturnType<typeof stubFetch>) {
  const [path, init] = fetchMock.mock.calls[0] ?? [];
  const headers = (init?.headers ?? {}) as Record<string, string>;
  return { path, method: init?.method, headers, body: init?.body };
}

beforeEach(() => {
  vi.stubGlobal("location", new URL("http://hookferry.localhost:8080/management"));
  vi.stubGlobal("document", { cookie: "XSRF-TOKEN=csrf-1" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("projects", () => {
  it("lists the projects and checks them, keeping an offset creation time", async () => {
    const fetchMock = stubFetch(
      Response.json({
        projects: [project(), project({ createdAt: "2026-12-15T16:00:00+07:00", extra: 1 })],
      }),
    );

    const result = await listProjects();

    expect(result).toEqual({
      ok: true,
      data: { projects: [project(), project({ createdAt: "2026-12-15T16:00:00+07:00" })] },
    });
    expect(sent(fetchMock)).toMatchObject({ path: "/api/management/projects", method: "GET" });
    expect(sent(fetchMock).headers).not.toHaveProperty("X-XSRF-TOKEN");
  });

  it.each([
    ["a version of 0", { version: 0 }, "$.projects[0].version"],
    ["a creation time without an offset", { createdAt: "2026-12-15T09:00:00" }, "createdAt"],
    ["a missing name", { name: undefined }, "$.projects[0].name"],
  ])("reports %s as a broken contract", async (_, overrides, field) => {
    stubFetch(Response.json({ projects: [project(overrides)] }));

    const result = await listProjects();

    expect(result).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", message: expect.stringContaining(field) as string },
    });
  });

  it("creates a project with a JSON body and the CSRF header, without If-Match", async () => {
    const fetchMock = stubFetch(Response.json(project({ version: 1 }), { status: 201 }));

    const result = await createProject("Shop");

    expect(result).toEqual({ ok: true, data: project({ version: 1 }) });
    const request = sent(fetchMock);
    expect(request).toMatchObject({ path: "/api/management/projects", method: "POST" });
    expect(request.body).toBe('{"name":"Shop"}');
    expect(request.headers["Content-Type"]).toBe("application/json");
    expect(request.headers["X-XSRF-TOKEN"]).toBe("csrf-1");
    expect(request.headers).not.toHaveProperty("If-Match");
  });

  it("renames at the version it read, sent as a strong entity tag", async () => {
    const fetchMock = stubFetch(Response.json(project({ name: "Store", version: 3 })));

    await renameProject(project(), "Store");

    const request = sent(fetchMock);
    expect(request).toMatchObject({
      path: `/api/management/projects/${PROJECT_ID}`,
      method: "PATCH",
    });
    expect(request.headers["If-Match"]).toBe('"2"');
    expect(request.body).toBe('{"name":"Store"}');
  });

  it("deletes at the version it read, and takes 204 as success", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    const result = await deleteProject(project());

    expect(result).toEqual({ ok: true, data: undefined });
    const request = sent(fetchMock);
    expect(request).toMatchObject({
      path: `/api/management/projects/${PROJECT_ID}`,
      method: "DELETE",
    });
    expect(request.headers["If-Match"]).toBe('"2"');
    expect(request.headers["X-XSRF-TOKEN"]).toBe("csrf-1");
    expect(request.body).toBeUndefined();
  });

  it("reports a delete answered with 200 as an invalid response", async () => {
    stubFetch(Response.json({}));

    expect(await deleteProject(project())).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", status: 200 },
    });
  });

  it("refuses a version that is not a whole number from 1 before calling", async () => {
    const fetchMock = stubFetch(Response.json({}));

    await expect(renameProject(project({ version: 0 }), "x")).rejects.toThrow(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an ID that is not a UUID before calling", () => {
    const fetchMock = stubFetch(Response.json({}));

    expect(() => renameProject(project({ id: "../endpoints" }), "x")).toThrow(RangeError);
    expect(() => listEndpoints("x")).toThrow(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("endpoints", () => {
  it("lists a project's endpoints and checks their tokens and statuses", async () => {
    const fetchMock = stubFetch(
      Response.json({ endpoints: [endpoint(), endpoint({ status: "DISABLED" })] }),
    );

    const result = await listEndpoints(PROJECT_ID);

    expect(result).toEqual({
      ok: true,
      data: { endpoints: [endpoint(), endpoint({ status: "DISABLED" })] },
    });
    expect(sent(fetchMock).path).toBe(`/api/management/projects/${PROJECT_ID}/endpoints`);
  });

  it.each([
    ["a short token", { ingestToken: "abc" }, "ingestToken"],
    ["an unknown status", { status: "PAUSED" }, "status"],
    ["an unknown source type", { sourceType: "GITHUB" }, "sourceType"],
  ])("reports %s as a broken contract", async (_, overrides, field) => {
    stubFetch(Response.json(endpoint(overrides)));

    expect(await getEndpoint(ENDPOINT_ID)).toMatchObject({
      ok: false,
      error: { kind: "invalid-response", message: expect.stringContaining(field) as string },
    });
  });

  it("creates an endpoint with its name and destination", async () => {
    const fetchMock = stubFetch(Response.json(endpoint({ version: 1 }), { status: 201 }));

    await createEndpoint(PROJECT_ID, { name: "Orders", destinationUrl: "http://echo:8080/o" });

    const request = sent(fetchMock);
    expect(request).toMatchObject({
      path: `/api/management/projects/${PROJECT_ID}/endpoints`,
      method: "POST",
    });
    expect(request.body).toBe('{"name":"Orders","destinationUrl":"http://echo:8080/o"}');
  });

  it("edits only the fields given, at the version it read", async () => {
    const fetchMock = stubFetch(Response.json(endpoint({ version: 4 })));

    await editEndpoint(endpoint(), { destinationUrl: "http://echo:8080/new" });

    const request = sent(fetchMock);
    expect(request).toMatchObject({
      path: `/api/management/endpoints/${ENDPOINT_ID}`,
      method: "PATCH",
    });
    expect(request.body).toBe('{"destinationUrl":"http://echo:8080/new"}');
    expect(request.headers["If-Match"]).toBe('"3"');
  });

  it.each(["disable", "enable", "rotate-token"] as const)(
    "POSTs %s without a body, at the version it read",
    async (action) => {
      const fetchMock = stubFetch(Response.json(endpoint({ version: 4 })));

      await changeEndpoint(endpoint(), action);

      const request = sent(fetchMock);
      expect(request).toMatchObject({
        path: `/api/management/endpoints/${ENDPOINT_ID}/${action}`,
        method: "POST",
      });
      expect(request.body).toBeUndefined();
      expect(request.headers).not.toHaveProperty("Content-Type");
      expect(request.headers["If-Match"]).toBe('"3"');
    },
  );

  it("deletes an endpoint at the version it read", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    expect(await deleteEndpoint(endpoint())).toEqual({ ok: true, data: undefined });
    expect(sent(fetchMock)).toMatchObject({
      path: `/api/management/endpoints/${ENDPOINT_ID}`,
      method: "DELETE",
    });
  });
});

describe("refused changes", () => {
  it("reports another change first as a version mismatch, with the problem's type", async () => {
    stubFetch(
      Response.json(
        {
          type: "urn:hookferry:problem:version-mismatch",
          title: "Version mismatch",
          status: 412,
          correlationId: "c-412",
        },
        { status: 412, headers: { "Content-Type": "application/problem+json" } },
      ),
    );

    const result = await renameProject(project(), "Store");

    if (result.ok) throw new Error("expected a refusal");
    expect(isVersionMismatch(result.error)).toBe(true);
    expect(problemType(result.error)).toBe("version-mismatch");
    expect(result.error.correlationId).toBe("c-412");
  });

  it("names no problem type for an answer without Problem Details", async () => {
    stubFetch(new Response(null, { status: 400 }));

    const result = await createProject("");

    if (result.ok) throw new Error("expected a refusal");
    expect(problemType(result.error)).toBeUndefined();
    expect(isVersionMismatch(result.error)).toBe(false);
  });
});
