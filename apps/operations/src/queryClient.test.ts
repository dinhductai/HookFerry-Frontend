import { ApiRequestError, type ApiError } from "@hookferry/api-client";
import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createOperationsQueryClient, refusalCheck } from "./queryClient";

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

describe("Operations QueryClient after a refusal", () => {
  const LIST = ["delivery", "events", "list"];
  const UNSHOWN_DETAIL = ["delivery", "events", "detail", "a"];

  /** A list a screen shows, loaded once, then refreshed with `failure`; and a detail no screen shows. */
  async function refreshListWith(failure: ApiError) {
    const client = createOperationsQueryClient(vi.fn());
    client.setQueryData(UNSHOWN_DETAIL, "detail held in memory");
    let fail = false;
    const shown = new QueryObserver(client, {
      queryKey: LIST,
      queryFn: () =>
        fail
          ? Promise.reject(new ApiRequestError(failure))
          : Promise.resolve("list held in memory"),
      retry: false,
    });
    const unsubscribe = shown.subscribe(() => undefined);
    await vi.waitFor(() => {
      expect(shown.getCurrentResult().data).toBe("list held in memory");
    });
    fail = true;
    await shown.refetch();
    unsubscribe();
    return client;
  }

  it.each([401, 403])(
    "forgets every event it holds after a %i, keeping the refusal where a screen shows it",
    async (status) => {
      const client = await refreshListWith(http(status));

      expect(client.getQueryState(LIST)).toMatchObject({ status: "error", data: undefined });
      expect(client.getQueryState(LIST)?.error).toBeInstanceOf(ApiRequestError);
      expect(client.getQueryCache().find({ queryKey: UNSHOWN_DETAIL })).toBeUndefined();
    },
  );

  it.each([
    ["a 5xx", http(503)],
    ["no answer", { kind: "network", message: "x", correlationId: "c" } satisfies ApiError],
  ])("keeps what it holds after %s", async (_, failure) => {
    const client = await refreshListWith(failure);

    expect(client.getQueryState(LIST)).toMatchObject({
      status: "error",
      data: "list held in memory",
    });
    expect(client.getQueryData(UNSHOWN_DETAIL)).toBe("detail held in memory");
  });
});

describe("Operations QueryClient and requests in flight (M1-4)", () => {
  const SLOW = ["delivery", "events", "detail", "slow"];

  /** A query a screen shows, whose request stays in flight until `answer` is called. */
  async function slowQuery(client: ReturnType<typeof createOperationsQueryClient>) {
    let signal: AbortSignal | undefined;
    let answer: (value: string) => void = () => undefined;
    const observer = new QueryObserver(client, {
      queryKey: SLOW,
      queryFn: ({ signal: requestSignal }) => {
        signal = requestSignal;
        const kept = refusalCheck(client);
        return new Promise<string>((resolve) => {
          answer = resolve;
        }).then(kept);
      },
      retry: false,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    await vi.waitFor(() => {
      expect(signal).toBeDefined();
    });
    return {
      unsubscribe,
      signal: () => signal,
      answer: (value: string) => {
        answer(value);
      },
    };
  }

  function refuse(client: ReturnType<typeof createOperationsQueryClient>, status: number) {
    return Promise.allSettled([
      client.query({
        queryKey: ["delivery", "events", "list"],
        queryFn: () => Promise.reject(new ApiRequestError(http(status))),
      }),
    ]);
  }

  it.each([401, 403])(
    "aborts every request in flight after a %i, and keeps none of their answers",
    async (status) => {
      const client = createOperationsQueryClient(vi.fn());
      const slow = await slowQuery(client);

      await refuse(client, status);
      await vi.waitFor(() => {
        expect(slow.signal()?.aborted).toBe(true);
      });
      slow.answer("protected data answered late");
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(client.getQueryState(SLOW)).toMatchObject({ status: "error", data: undefined });
      expect(client.getQueryState(SLOW)?.error).toBeInstanceOf(ApiRequestError);
      slow.unsubscribe();
    },
  );

  it("keeps requests in flight, and their answers, after a 5xx", async () => {
    const client = createOperationsQueryClient(vi.fn());
    const slow = await slowQuery(client);

    await refuse(client, 503);
    slow.answer("data answered after a 5xx elsewhere");
    await vi.waitFor(() => {
      expect(client.getQueryData(SLOW)).toBe("data answered after a 5xx elsewhere");
    });

    expect(slow.signal()?.aborted).toBe(false);
    slow.unsubscribe();
  });

  it("refuses an answer to a request sent before a refusal, even a successful one", async () => {
    const client = createOperationsQueryClient(vi.fn());
    const sentBefore = refusalCheck(client);

    await refuse(client, 403);

    expect(() => sentBefore("a late success")).toThrow(ApiRequestError);
  });

  it("loads a query started after the refusal as usual", async () => {
    const client = createOperationsQueryClient(vi.fn());
    await refuse(client, 403);

    const data = await client.query({
      queryKey: SLOW,
      queryFn: () => Promise.resolve("loaded after the refusal").then(refusalCheck(client)),
    });

    expect(data).toBe("loaded after the refusal");
  });

  it("counts a refusal that a late answer throws again only once", async () => {
    const client = createOperationsQueryClient(vi.fn());
    const sentBefore = refusalCheck(client);
    await refuse(client, 403);
    const sentAfter = refusalCheck(client);

    // The late answer's query fails with the same refusal: not a new one, so a request sent since still counts.
    await Promise.allSettled([
      client.query({
        queryKey: ["late"],
        queryFn: () => Promise.resolve("late").then(sentBefore),
      }),
    ]);

    expect(sentAfter("sent after the refusal")).toBe("sent after the refusal");
  });
});
