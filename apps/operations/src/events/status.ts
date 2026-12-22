import type {
  AttemptDetail,
  CancelReason,
  AttemptOutcome,
  EventDetail,
  LastAttempt,
  RunStatus,
} from "@hookferry/api-client";
import type { IconName, StatusTone } from "@hookferry/ui";

/** How a status looks: its words, tone and icon. Every status has all three, so none is shown by colour alone. */
export type StatusLook = { label: string; tone: StatusTone; icon: IconName };

/** Run statuses; the `Record` makes the compiler insist on every status the API defines. */
export const RUN_STATUS_LOOKS: Record<RunStatus, StatusLook> = {
  QUEUED: { label: "Queued", tone: "neutral", icon: "clock" },
  IN_PROGRESS: { label: "In progress", tone: "info", icon: "half-circle" },
  SUCCEEDED: { label: "Succeeded", tone: "success", icon: "check-circle" },
  FAILED: { label: "Failed", tone: "danger", icon: "x-circle" },
  EXHAUSTED: { label: "Exhausted", tone: "danger", icon: "x-circle" },
  CANCELLED: { label: "Cancelled", tone: "neutral", icon: "ban" },
};

/** Why a run was cancelled, in words (M1-5). */
export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  ENDPOINT_DISABLED: "The endpoint was disabled",
  ENDPOINT_DELETED: "The endpoint was deleted",
  DESTINATION_CHANGED: "The endpoint's destination changed",
  ENDPOINT_UNKNOWN: "Its endpoint stayed unknown for a day",
};

/** An event the API reports with no run (`latestRun: null`, or no runs): nothing is inferred. */
export const NO_RUN_LOOK: StatusLook = { label: "No run", tone: "neutral", icon: "dashed-minus" };

export const ATTEMPT_OUTCOME_LOOKS: Record<AttemptOutcome, StatusLook> = {
  SUCCEEDED: { label: "Succeeded", tone: "success", icon: "check-circle" },
  HTTP_ERROR: { label: "HTTP error", tone: "danger", icon: "x-circle" },
  TIMEOUT: { label: "Timed out", tone: "danger", icon: "x-circle" },
  CONNECTION_ERROR: { label: "Connection error", tone: "danger", icon: "x-circle" },
  BLOCKED: { label: "Blocked", tone: "danger", icon: "ban" },
  INTERRUPTED: { label: "Interrupted", tone: "warning", icon: "pause-circle" },
};

/** An attempt with no outcome yet: it has started and not finished. */
export const IN_FLIGHT_LOOK: StatusLook = { label: "In flight", tone: "info", icon: "dashed-ring" };

/** A queued run that was already attempted (M2-1): it waits for its next attempt. */
export const RETRYING_LOOK: StatusLook = { label: "Retrying", tone: "warning", icon: "clock" };

type RunState = { status: RunStatus; attemptCount: number };

/** Whether a run failed at least once and is queued to be sent again. */
export function isRetrying(run: RunState): boolean {
  return run.status === "QUEUED" && run.attemptCount > 0;
}

export function runLook(run: RunState | null | undefined): StatusLook {
  if (!run) {
    return NO_RUN_LOOK;
  }
  return isRetrying(run) ? RETRYING_LOOK : RUN_STATUS_LOOKS[run.status];
}

export function attemptLook(outcome: AttemptOutcome | null): StatusLook {
  return outcome === null ? IN_FLIGHT_LOOK : ATTEMPT_OUTCOME_LOOKS[outcome];
}

/** Whether a run has reached its end: Succeeded, Failed, Exhausted or Cancelled. Queued and In progress runs still change. */
export function isRunFinished(status: RunStatus): boolean {
  return status !== "QUEUED" && status !== "IN_PROGRESS";
}

/**
 * The list's "Last response" cell. The HTTP status code when one arrived, shown on its own: a code alone never
 * decides whether delivery succeeded, the run status does. Otherwise what happened instead.
 */
export function lastResponse(attempt: LastAttempt | AttemptDetail | null | undefined): {
  text: string;
  isStatusCode: boolean;
  description?: string;
} {
  if (!attempt) {
    return { text: "—", isStatusCode: false, description: "No attempt yet" };
  }
  if (attempt.statusCode !== null) {
    return { text: String(attempt.statusCode), isStatusCode: true };
  }
  return { text: attemptLook(attempt.outcome).label, isStatusCode: false };
}

/** The run the API lists first, which is the newest, so it decides the event's delivery state. */
export function latestRunOf(event: EventDetail) {
  return event.runs[0];
}
