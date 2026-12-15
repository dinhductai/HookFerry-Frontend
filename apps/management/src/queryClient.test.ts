import { ApiRequestError, type ApiError } from "@hookferry/api-client";
import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createManagementQueryClient } from "./queryClient";

const http = (status: number): ApiError => ({
  kind: "http",
  status,
  problem: undefined,
  correlationId: "c-1",
});

const ENDPOINT = ["management", "endpoints", "e"];
const PROJECTS = ["management", "projects"];

/** A client holding an endpoint (with its token) that no screen shows, and a project list a screen shows. */
async function clientWithData(onUnauthorized = vi.fn()) {
  const client = createManagementQueryClient(onUnauthorized);
  client.setQueryData(ENDPOINT, "endpoint with its ingest token");
  const shown = new QueryObserver(client, {
    queryKey: PROJECTS,
    queryFn: () => Promise.resolve("projects"),
  });
  const unsubscribe = shown.subscribe(() => undefined);
  await vi.waitFor(() => {
    expect(shown.getCurrentResult().data).toBe("projects");
  });
  return { client, unsubscribe };
}

function failingChange(client: ReturnType<typeof createManagementQueryClient>, error: ApiError) {
  return client
    .getMutationCache()
    .build(client, { mutationFn: () => Promise.reject(new ApiRequestError(error)) })
    .execute(undefined)
    .catch(() => undefined);
}

describe("Management QueryClient", () => {
  it("retries a read without an answer or after a 5xx, at most twice, and never a change", () => {
    const client = createManagementQueryClient(vi.fn());
    const retry = client.getDefaultOptions().queries?.retry;
    if (typeof retry !== "function") throw new Error("retry is not a function");

    expect(retry(0, new ApiRequestError(http(503)))).toBe(true);
    expect(retry(2, new ApiRequestError(http(503)))).toBe(false);
    expect(retry(0, new ApiRequestError(http(412)))).toBe(false);
    expect(client.getDefaultOptions().mutations?.retry).toBe(false);
  });

  it.each([401, 403])(
    "forgets every project and endpoint after a change refused with %i",
    async (status) => {
      const { client, unsubscribe } = await clientWithData();

      await failingChange(client, http(status));

      expect(client.getQueryCache().find({ queryKey: ENDPOINT })).toBeUndefined();
      expect(client.getQueryState(PROJECTS)).toMatchObject({ status: "error", data: undefined });
      unsubscribe();
    },
  );

  it("keeps what it holds after a change refused with 412 or 400", async () => {
    const { client, unsubscribe } = await clientWithData();

    await failingChange(client, http(412));
    await failingChange(client, http(400));

    expect(client.getQueryData(ENDPOINT)).toBe("endpoint with its ingest token");
    expect(client.getQueryData(PROJECTS)).toBe("projects");
    unsubscribe();
  });

  it("calls onUnauthorized once for 401s from reads and changes, and never for a 403", async () => {
    const onUnauthorized = vi.fn();
    const { client, unsubscribe } = await clientWithData(onUnauthorized);

    await failingChange(client, http(403));
    expect(onUnauthorized).not.toHaveBeenCalled();
    await failingChange(client, http(401));
    await Promise.allSettled([
      client.query({
        queryKey: ["management", "projects", "x"],
        queryFn: () => Promise.reject(new ApiRequestError(http(401))),
        retry: false,
      }),
    ]);

    expect(onUnauthorized).toHaveBeenCalledOnce();
    unsubscribe();
  });
});
