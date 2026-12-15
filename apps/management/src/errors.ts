import { ApiRequestError } from "@hookferry/api-client";

/** What a failed request means for the user: fixed words, plus only validated facts from the server. */
export type ErrorView = {
  title: string;
  message: string;
  /** "HTTP 412", the problem type and the correlation ID, as far as they are known. */
  status?: string;
  problemType?: string;
  correlationId?: string;
  /** Whether trying the same request again can help: only without a response or after a 5xx. */
  retryable: boolean;
};

/**
 * Describes a failed read or change in fixed sentences, with the Problem Details fields the API client has already
 * validated (detail, type, correlation ID) and nothing else from the server. `title` names what failed, such as
 * "Couldn't load projects" or "Couldn't rename the project". A change that got no answer is never called safe to
 * repeat: it may have been applied, so the user is asked to reload instead.
 *
 * Never quotes a destination URL: Management's errors never contain one, and this function adds none.
 */
export function describeError(
  error: unknown,
  title: string,
  request: "read" | "change" = "read",
): ErrorView {
  if (!(error instanceof ApiRequestError)) {
    return { title, message: "Something went wrong on this page. Try again.", retryable: true };
  }
  const failure = error.error;
  const correlationId = failure.correlationId;
  switch (failure.kind) {
    case "network":
      return {
        title,
        message:
          request === "change"
            ? "Couldn't reach HookFerry, so the change may or may not have been applied. Reload the page to see."
            : "Couldn't reach HookFerry. Check that it is running, then try again.",
        correlationId,
        retryable: request === "read",
      };
    case "redirect":
      return {
        title,
        message: "HookFerry answered with an unexpected redirect.",
        correlationId,
        retryable: request === "read",
      };
    case "invalid-response":
      return {
        title,
        message:
          request === "change"
            ? "HookFerry accepted the change but returned a response this page doesn't understand. Reload the page."
            : "HookFerry returned a response this page doesn't understand.",
        correlationId,
        retryable: request === "read",
      };
    case "http":
      break;
  }

  const { status, problem } = failure;
  const facts = {
    status: `HTTP ${String(status)}`,
    ...(problem?.type ? { problemType: problem.type } : {}),
    correlationId,
  };
  switch (status) {
    case 401:
      return {
        title: "Sign-in required",
        message: "Your session has ended. HookFerry is asking you to sign in again.",
        ...facts,
        retryable: false,
      };
    case 403:
      return {
        title: "You don't have permission to manage projects and endpoints",
        message: "Managing them needs the hookferry-admin role. Ask an administrator for access.",
        ...facts,
        retryable: false,
      };
    case 404:
      return {
        title,
        message: "It no longer exists: it may have been deleted in another tab.",
        ...facts,
        retryable: false,
      };
    case 412:
      return {
        title,
        message:
          "Someone changed it first, in another tab or session. The page now shows the latest version: check it, " +
          "then try again.",
        ...facts,
        retryable: false,
      };
    case 400:
      return {
        title,
        message: problem?.detail ?? "HookFerry refused the values entered.",
        ...facts,
        retryable: false,
      };
  }
  return {
    title,
    message:
      problem?.detail ??
      (status >= 500
        ? "HookFerry couldn't answer. Try again in a moment."
        : "HookFerry refused the request."),
    ...facts,
    retryable: status >= 500,
  };
}

/** Whether a failure is a 412: the screen should read the resource again before the user tries again. */
export function isConflict(error: unknown): boolean {
  return (
    error instanceof ApiRequestError && error.error.kind === "http" && error.error.status === 412
  );
}
