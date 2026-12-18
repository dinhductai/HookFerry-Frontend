import { ContractViolation, type Validator } from "./contract";

/**
 * An RFC 9457 Problem Details body, as returned by the BFF and the services. Only fields that pass the checks in
 * {@link parseProblem} are kept, so each one is safe to show as text.
 */
export type ProblemDetails = {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  correlationId?: string;
};

export type ApiError =
  /** The server answered with an error status. */
  | { kind: "http"; status: number; problem: ProblemDetails | undefined; correlationId: string }
  /** The server answered with a redirect, which is never followed (status 0 when the browser hides it). */
  | { kind: "redirect"; status: number; correlationId: string }
  /** The server answered 2xx, but not with a usable body: empty, not JSON, invalid JSON, or not the contract's shape. */
  | { kind: "invalid-response"; status: number; message: string; correlationId: string }
  /** No usable response: offline, aborted, or the connection failed while reading the body. */
  | { kind: "network"; message: string; correlationId: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/** An {@link ApiError} as an exception, for callers such as TanStack Query that expect a failed call to throw. */
export class ApiRequestError extends Error {
  constructor(readonly error: ApiError) {
    // The kind and status only: never a URL, a body or a server message.
    super(
      error.kind === "http" || error.kind === "redirect"
        ? `${error.kind} ${String(error.status)}`
        : error.kind,
    );
    this.name = "ApiRequestError";
  }
}

/**
 * Whether the same request may succeed if repeated: no response at all, or a 5xx. Client errors, redirects and
 * responses that break the contract fail the same way every time.
 */
export function isTransient(error: ApiError): boolean {
  return error.kind === "network" || (error.kind === "http" && error.status >= 500);
}

export const CORRELATION_HEADER = "X-Correlation-ID";

const API_PREFIX = "/api/";

/** The backend's correlation ID format: 1 to 64 letters, digits, `-` or `_`. */
const CORRELATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * How long a call may take, reading the response body included, before it ends as a network error. A server that
 * accepts a request and never answers (Delivery has no statement timeout yet, TD-23) must not leave a screen waiting
 * forever while it looks up to date.
 */
export const REQUEST_TIMEOUT_MILLIS = 10_000;

/** Statuses that carry a Location to follow; other 3xx (300, 304) are reported as http errors. */
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/** Options of a call: the caller's abort signal, the response's contract check, and the timeout (10 s by default). */
export type RequestOptions<T> = {
  signal?: AbortSignal;
  validate?: Validator<T>;
  timeoutMillis?: number;
};

/**
 * Options of a change (M1-5): a JSON body, and the version the caller read, sent as `If-Match: "<version>"` so the
 * server refuses the change with 412 if another came first.
 */
export type ChangeOptions<T> = RequestOptions<T> & { body?: unknown; ifMatch?: number };

/**
 * GETs JSON from a same-origin `/api/` path, with a new correlation ID for the call.
 *
 * Every response becomes an `ApiResult`: errors are returned, not thrown, and carry the correlation ID that the
 * error state shows to the user. Only a path outside the allowed boundary throws, because that is a programming
 * error. Redirects are never followed, so a response cannot lead the request outside that boundary.
 *
 * With `validate`, a 2xx body that does not match the API contract becomes an `invalid-response` error naming the
 * field that failed. Without it, `T` is only the caller's expectation. A call that takes longer than `timeoutMillis`
 * (10 s by default) is aborted and returned as a network error; the caller's `signal` aborts it too.
 */
export function getJson<T>(path: string, options: RequestOptions<T> = {}): Promise<ApiResult<T>> {
  return send("GET", path, options);
}

/**
 * POSTs to a same-origin `/api/` path, with an optional JSON body and `If-Match`, and reads a JSON answer, as
 * {@link getJson} does. The request carries the CSRF token the BFF set in the `XSRF-TOKEN` cookie, in the
 * `X-XSRF-TOKEN` header (M1-3); without that cookie it is sent without the header, and the BFF refuses it with 403.
 */
export function postJson<T>(path: string, options: ChangeOptions<T> = {}): Promise<ApiResult<T>> {
  return send("POST", path, options);
}

/** PATCHes a same-origin `/api/` path with the CSRF header, as {@link postJson} does, and reads a JSON answer. */
export function patchJson<T>(path: string, options: ChangeOptions<T> = {}): Promise<ApiResult<T>> {
  return send("PATCH", path, options);
}

/**
 * DELETEs a same-origin `/api/` path with the CSRF header, as {@link postJson} does. Success is a 204 without a body,
 * returned as `undefined`; any other 2xx is an `invalid-response` error.
 */
export function deleteResource(
  path: string,
  options: Omit<ChangeOptions<undefined>, "body" | "validate"> = {},
): Promise<ApiResult<undefined>> {
  return send("DELETE", path, options);
}

/** The cookie in which the BFF hands the CSRF token to the page, and the header in which the page sends it back. */
export const CSRF_COOKIE = "XSRF-TOKEN";
export const CSRF_HEADER = "X-XSRF-TOKEN";

/** The CSRF token from the page's cookies, or undefined when the BFF has not set one yet. */
export function csrfToken(): string | undefined {
  const cookies = typeof document === "undefined" ? "" : document.cookie;
  for (const pair of cookies.split(";")) {
    const [name, ...value] = pair.trim().split("=");
    if (name === CSRF_COOKIE && value.length > 0) {
      const token = decodeURIComponent(value.join("="));
      return token === "" ? undefined : token;
    }
  }
  return undefined;
}

async function send<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  options: ChangeOptions<T>,
): Promise<ApiResult<T>> {
  const apiPath = toSameOriginApiPath(path);
  const sentId = crypto.randomUUID();
  const headers: Record<string, string> = {
    Accept: "application/json",
    [CORRELATION_HEADER]: sentId,
  };
  const token = method === "GET" ? undefined : csrfToken();
  if (token !== undefined) {
    headers[CSRF_HEADER] = token;
  }
  if (options.ifMatch !== undefined) {
    if (!Number.isSafeInteger(options.ifMatch) || options.ifMatch < 1) {
      throw new RangeError("ifMatch must be a version: a whole number from 1");
    }
    headers["If-Match"] = `"${String(options.ifMatch)}"`;
  }
  let body: string | undefined;
  if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(apiPath, {
      method,
      credentials: "same-origin",
      redirect: "manual",
      headers,
      ...(body === undefined ? {} : { body }),
      signal: withTimeout(options.signal, options.timeoutMillis ?? REQUEST_TIMEOUT_MILLIS),
    });
  } catch (cause) {
    return {
      ok: false,
      error: { kind: "network", message: messageOf(cause), correlationId: sentId },
    };
  }

  const receivedId = response.headers.get(CORRELATION_HEADER);
  const correlationId =
    receivedId !== null && CORRELATION_ID_PATTERN.test(receivedId) ? receivedId : sentId;
  // Browsers report a manual redirect as an opaque response with status 0; other runtimes return the 3xx itself.
  if (response.type === "opaqueredirect" || REDIRECT_STATUSES.has(response.status)) {
    return { ok: false, error: { kind: "redirect", status: response.status, correlationId } };
  }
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
  if (method === "DELETE") {
    return response.status === 204
      ? { ok: true, data: undefined as T }
      : {
          ok: false,
          error: {
            kind: "invalid-response",
            status: response.status,
            message: `Expected 204 No Content but received ${String(response.status)}`,
            correlationId,
          },
        };
  }
  return readJson(response, correlationId, options.validate);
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

async function readJson<T>(
  response: Response,
  correlationId: string,
  validate: Validator<T> | undefined,
): Promise<ApiResult<T>> {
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
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return invalid("The response body is not valid JSON");
  }
  if (!validate) {
    return { ok: true, data: body as T };
  }
  try {
    return { ok: true, data: validate(body, "$") };
  } catch (cause) {
    if (cause instanceof ContractViolation) {
      return invalid(`The response does not match the API contract: ${cause.message}`);
    }
    throw cause;
  }
}

async function readProblem(response: Response): Promise<ProblemDetails | undefined> {
  if (mediaTypeOf(response.headers.get("Content-Type")) !== "application/problem+json") {
    return undefined;
  }
  try {
    return parseProblem(await response.json());
  } catch {
    return undefined;
  }
}

/** A problem `type` is a URI: a URN such as urn:hookferry:problem:event-not-found, an http(s) URL or about:blank. */
const PROBLEM_TYPE_PATTERN = /^(urn:|https?:\/\/|about:)[\x21-\x7e]{1,200}$/;

function boundedText(value: unknown, maxLength: number): string | undefined {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength
    ? value
    : undefined;
}

/**
 * Keeps only the Problem Details fields with the expected type, format and length, and drops the rest. The result is
 * shown to users as text, so a server that sends something unexpected cannot fill the screen with it.
 */
export function parseProblem(body: unknown): ProblemDetails | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return undefined;
  }
  const fields = body as Record<string, unknown>;
  const problem: ProblemDetails = {};
  const type = boundedText(fields.type, 220);
  if (type !== undefined && PROBLEM_TYPE_PATTERN.test(type)) {
    problem.type = type;
  }
  const title = boundedText(fields.title, 200);
  if (title !== undefined) {
    problem.title = title;
  }
  const status = fields.status;
  if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) {
    problem.status = status;
  }
  const detail = boundedText(fields.detail, 500);
  if (detail !== undefined) {
    problem.detail = detail;
  }
  const instance = boundedText(fields.instance, 200);
  if (instance !== undefined) {
    problem.instance = instance;
  }
  const correlationId = fields.correlationId;
  if (typeof correlationId === "string" && CORRELATION_ID_PATTERN.test(correlationId)) {
    problem.correlationId = correlationId;
  }
  return problem;
}

function mediaTypeOf(contentType: string | null): string {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function isJsonMediaType(contentType: string | null): boolean {
  const mediaType = mediaTypeOf(contentType);
  return mediaType === "application/json" || mediaType.endsWith("+json");
}

/** The caller's signal, if any, combined with a timeout: whichever fires first aborts the call. */
function withTimeout(signal: AbortSignal | undefined, timeoutMillis: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMillis);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function messageOf(cause: unknown): string {
  if (cause instanceof DOMException && cause.name === "TimeoutError") {
    return "The request timed out";
  }
  return cause instanceof Error ? cause.message : "Network request failed";
}

export { ContractViolation, parseInstant } from "./contract";
export * from "./delivery";
export * from "./ingestion";
export * from "./management";
export * from "./session";
