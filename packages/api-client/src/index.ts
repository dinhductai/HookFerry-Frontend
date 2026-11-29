/** An RFC 9457 Problem Details body, as returned by the BFF and the services. */
export type ProblemDetails = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  correlationId?: string;
};

export type ApiError =
  /** The server answered with an error status. */
  | { kind: "http"; status: number; problem: ProblemDetails | undefined; correlationId: string }
  /** The server answered with a redirect, which is never followed (status 0 when the browser hides it). */
  | { kind: "redirect"; status: number; correlationId: string }
  /** The server answered 2xx, but not with a JSON body: empty, not JSON, or invalid JSON. */
  | { kind: "invalid-response"; status: number; message: string; correlationId: string }
  /** No usable response: offline, aborted, or the connection failed while reading the body. */
  | { kind: "network"; message: string; correlationId: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export const CORRELATION_HEADER = "X-Correlation-ID";

const API_PREFIX = "/api/";

/** Statuses that carry a Location to follow; other 3xx (300, 304) are reported as http errors. */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * GETs JSON from a same-origin `/api/` path, with a new correlation ID for the call.
 *
 * Every response becomes an `ApiResult`: errors are returned, not thrown, and carry the correlation ID that the
 * error state shows to the user. Only a path outside the allowed boundary throws, because that is a programming
 * error. Redirects are never followed, so a response cannot lead the request outside that boundary.
 * The body is not validated against `T`: `T` is the caller's expectation until generated OpenAPI types arrive.
 */
export async function getJson<T>(
  path: string,
  options: { signal?: AbortSignal } = {},
): Promise<ApiResult<T>> {
  const apiPath = toSameOriginApiPath(path);
  const sentId = crypto.randomUUID();

  let response: Response;
  try {
    response = await fetch(apiPath, {
      method: "GET",
      credentials: "same-origin",
      redirect: "manual",
      headers: { Accept: "application/json", [CORRELATION_HEADER]: sentId },
      ...(options.signal ? { signal: options.signal } : {}),
    });
  } catch (cause) {
    return {
      ok: false,
      error: { kind: "network", message: messageOf(cause), correlationId: sentId },
    };
  }

  const correlationId = response.headers.get(CORRELATION_HEADER) ?? sentId;
  // Browsers report a manual redirect as an opaque response with status 0; other runtimes return the 3xx itself.
  if (response.type === "opaqueredirect" || REDIRECT_STATUSES.has(response.status)) {
    return { ok: false, error: { kind: "redirect", status: response.status, correlationId } };
  }
  if (!response.ok) {
    const problem = await readProblem(response);
    const problemId = problem?.correlationId;
    return {
      ok: false,
      error: {
        kind: "http",
        status: response.status,
        problem,
        correlationId: typeof problemId === "string" ? problemId : correlationId,
      },
    };
  }
  return readJson<T>(response, correlationId);
}

/**
 * Resolves `path` against this page's origin, so dot segments, encoded dots, backslashes, protocol-relative and
 * absolute URLs are all normalised first, and returns it as a path plus query. Throws unless the result stays on
 * this origin and under `/api/`. Encoded slashes and backslashes are refused too, because servers and proxies
 * disagree about whether they separate path segments.
 */
function toSameOriginApiPath(path: string): string {
  const origin = globalThis.location.origin;
  const url = new URL(path, origin);
  if (
    url.origin !== origin ||
    !url.pathname.startsWith(API_PREFIX) ||
    /%2f|%5c/i.test(url.pathname)
  ) {
    throw new Error(`api-client only calls same-origin ${API_PREFIX} paths, not "${path}"`);
  }
  return url.pathname + url.search;
}

async function readJson<T>(response: Response, correlationId: string): Promise<ApiResult<T>> {
  const invalid = (message: string): ApiResult<T> => ({
    ok: false,
    error: { kind: "invalid-response", status: response.status, message, correlationId },
  });

  let text: string;
  try {
    text = await response.text();
  } catch (cause) {
    return { ok: false, error: { kind: "network", message: messageOf(cause), correlationId } };
  }
  if (text.trim() === "") {
    return invalid("The response body is empty");
  }
  const contentType = response.headers.get("Content-Type");
  if (!isJsonMediaType(contentType)) {
    return invalid(`Expected a JSON response but received ${contentType ?? "no content type"}`);
  }
  try {
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return invalid("The response body is not valid JSON");
  }
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  if (mediaTypeOf(response.headers.get("Content-Type")) !== "application/problem+json") {
    return undefined;
  }
  try {
    const body: unknown = await response.json();
    return typeof body === "object" && body !== null ? body : undefined;
  } catch {
    return undefined;
  }
}

function mediaTypeOf(contentType: string | null): string {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function isJsonMediaType(contentType: string | null): boolean {
  const mediaType = mediaTypeOf(contentType);
  return mediaType === "application/json" || mediaType.endsWith("+json");
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : "Network request failed";
}
