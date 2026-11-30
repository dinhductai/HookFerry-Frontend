import { ApiRequestError } from "@hookferry/api-client";

/** What a failed request means for the user: fixed words, plus only validated facts from the server. */
export type ErrorView = {
  title: string;
  message: string;
  /** "HTTP 503", the problem type and the correlation ID, as far as they are known. */
  status?: string;
  problemType?: string;
  correlationId?: string;
  /** Whether trying again can help; never for 401, 403, 400 or 404. */
  retryable: boolean;
};

/**
 * Describes a failed request in fixed sentences. From the server it uses only the Problem Details fields the API
 * client has already validated (detail, type, correlation ID): never a raw body, stack trace, URL or exception text.
 */
export function describeError(error: unknown, subject: "events" | "event"): ErrorView {
  const what = subject === "events" ? "events" : "this event";
  if (!(error instanceof ApiRequestError)) {
    return {
      title: `Couldn't load ${what}`,
      message: "Something went wrong on this page. Try again.",
      retryable: true,
    };
  }
  const failure = error.error;
  const correlationId = failure.correlationId;
  switch (failure.kind) {
    case "network":
      return {
        title: `Couldn't load ${what}`,
        message: "Couldn't reach HookFerry. Check that it is running, then try again.",
        correlationId,
        retryable: true,
      };
    case "redirect":
      return {
        title: `Couldn't load ${what}`,
        message: "HookFerry answered with an unexpected redirect.",
        correlationId,
        retryable: true,
      };
    case "invalid-response":
      return {
        title: `Couldn't load ${what}`,
        message: "HookFerry returned a response this page doesn't understand.",
        correlationId,
        retryable: true,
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
  if (status === 401) {
    return {
      title: "Sign-in required",
      message: "Your session has ended. HookFerry is asking you to sign in again.",
      ...facts,
      retryable: false,
    };
  }
  if (status === 403) {
    return {
      title: `You don't have permission to view ${subject}`,
      message: "Ask an administrator for access.",
      ...facts,
      retryable: false,
    };
  }
  if (status === 404 && subject === "event") {
    return {
      title: "Event not found",
      message: problem?.detail ?? "No event with this ID is stored.",
      ...facts,
      retryable: false,
    };
  }
  if (status === 400 && subject === "event") {
    return {
      title: "This isn't a valid event ID",
      message:
        problem?.detail ?? "Event IDs are UUIDs, such as 3f2c9a1e-7b4d-4c1a-9e2f-0a1b2c3d4e5f.",
      ...facts,
      retryable: false,
    };
  }
  return {
    title: `Couldn't load ${what}`,
    message:
      problem?.detail ??
      (status >= 500
        ? "HookFerry couldn't answer. Try again in a moment."
        : "HookFerry refused the request."),
    ...facts,
    retryable: status >= 500,
  };
}
