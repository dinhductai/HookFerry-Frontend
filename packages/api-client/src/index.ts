/** An RFC 9457 Problem Details body, as returned by the BFF and the services. */
export type ProblemDetails = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  correlationId?: string;
};

export type ApiError =
  | { kind: "http"; status: number; problem: ProblemDetails | undefined; correlationId: string }
  | { kind: "network"; message: string; correlationId: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export const CORRELATION_HEADER = "X-Correlation-ID";

/**
 * GETs JSON from a same-origin `/api/` path, with a new correlation ID for the call.
 *
 * Errors are returned, not thrown, and carry the correlation ID that the error state shows to the user.
 * The response body is not validated: `T` is the caller's expectation until generated OpenAPI types arrive.
 */
export async function getJson<T>(
  path: string,
  options: { signal?: AbortSignal } = {},
): Promise<ApiResult<T>> {
  if (!path.startsWith("/api/")) {
    throw new Error(`api-client only calls same-origin /api/ paths, not "${path}"`);
  }
  const sentId = crypto.randomUUID();

  let response: Response;
  try {
    response = await fetch(path, {
      method: "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json", [CORRELATION_HEADER]: sentId },
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Network request failed";
    return { ok: false, error: { kind: "network", message, correlationId: sentId } };
  }

  const correlationId = response.headers.get(CORRELATION_HEADER) ?? sentId;
  if (!response.ok) {
    const problem = await readProblem(response);
    return {
      ok: false,
      error: {
        kind: "http",
        status: response.status,
        problem,
        correlationId: problem?.correlationId ?? correlationId,
      },
    };
  }
  return { ok: true, data: (await response.json()) as T };
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  if (!response.headers.get("Content-Type")?.includes("application/problem+json")) {
    return undefined;
  }
  try {
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null ? body : undefined;
  } catch {
    return undefined;
  }
}
