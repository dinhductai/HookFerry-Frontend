import { ApiRequestError, type ApiError } from "@hookferry/api-client";
import { describe, expect, it, vi } from "vitest";
import { createOperationsQueryClient } from "./queryClient";

const http = (status: number): ApiError => ({
  kind: "http",
  status,
  problem: undefined,
  correlationId: "c-1",
});

function retryOf(onUnauthorized = vi.fn()) {
  const client = createOperationsQueryClient(onUnauthorized);
  const retry = client.getDefaultOptions().queries?.retry;
  if (typeof retry !== "function") {
    throw new Error("retry is not a function");
  }
  return retry;
}

describe("Operations QueryClient", () => {
  it("retries a missing response or a 5xx at most twice", () => {
    const retry = retryOf();
    const network = new ApiRequestError({ kind: "network", message: "x", correlationId: "c" });

    expect(retry(0, network)).toBe(true);
    expect(retry(1, new ApiRequestError(http(503)))).toBe(true);
    expect(retry(2, new ApiRequestError(http(500)))).toBe(false);
  });

  it.each([400, 401, 403, 404])("never retries a %i", (status) => {
    expect(retryOf()(0, new ApiRequestError(http(status)))).toBe(false);
  });

  it("never retries a redirect, a broken response or an unknown error", () => {
    const retry = retryOf();

    expect(
      retry(0, new ApiRequestError({ kind: "redirect", status: 302, correlationId: "c" })),
    ).toBe(false);
    expect(
      retry(
        0,
        new ApiRequestError({
          kind: "invalid-response",
          status: 200,
          message: "x",
          correlationId: "c",
        }),
      ),
    ).toBe(false);
    expect(retry(0, new Error("bug"))).toBe(false);
  });

  it("calls onUnauthorized once, however many queries get a 401", async () => {
    const onUnauthorized = vi.fn();
    const client = createOperationsQueryClient(onUnauthorized);
    const fail401 = () => Promise.reject(new ApiRequestError(http(401)));

    await Promise.allSettled([
      client.query({ queryKey: ["a"], queryFn: fail401 }),
      client.query({ queryKey: ["b"], queryFn: fail401 }),
    ]);
    await Promise.allSettled([client.query({ queryKey: ["c"], queryFn: fail401 })]);

    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("does not call onUnauthorized for a 403", async () => {
    const onUnauthorized = vi.fn();
    const client = createOperationsQueryClient(onUnauthorized);

    await Promise.allSettled([
      client.query({
        queryKey: ["a"],
        queryFn: () => Promise.reject(new ApiRequestError(http(403))),
      }),
    ]);

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
