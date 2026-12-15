import { Alert, Button, CopyButton, Icon, type IconName } from "@hookferry/ui";
import type { ReactNode } from "react";
import type { ErrorView } from "./errors";

type ProblemAlertProps = {
  view: ErrorView;
  /** Try again, when it can help. */
  onRetry?: () => void;
  /** Another way out, such as a link back to the list. */
  action?: ReactNode;
  /** "warning" for a failed refresh beside data that is still shown. */
  tone?: "danger" | "warning" | "neutral";
  role?: "alert" | "status" | null;
};

function iconFor(view: ErrorView, tone: ProblemAlertProps["tone"]): IconName {
  if (view.status === "HTTP 401" || view.status === "HTTP 403") return "lock";
  if (tone === "warning") return "warning";
  return view.retryable ? "x-circle" : "dashed-minus";
}

/** A failed request, as text: what happened, the HTTP status, the problem type and the correlation ID to report. */
export function ProblemAlert({ view, onRetry, action, tone, role = "alert" }: ProblemAlertProps) {
  const alertTone = tone ?? (view.retryable ? "danger" : "neutral");
  const retry =
    view.retryable && onRetry ? (
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        <Icon name="refresh" />
        Try again
      </Button>
    ) : undefined;
  return (
    <Alert
      tone={alertTone}
      icon={iconFor(view, tone)}
      title={view.title}
      role={role}
      action={retry ?? action}
    >
      <p>{view.message}</p>
      {(view.status ?? view.problemType ?? view.correlationId) !== undefined && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {view.status && (
            <span>
              {view.status}
              {view.problemType && (
                <>
                  {" · "}
                  <span className="font-mono [overflow-wrap:anywhere]">{view.problemType}</span>
                </>
              )}
            </span>
          )}
          {view.correlationId && (
            <span className="inline-flex items-center gap-1">
              Correlation ID <span className="font-mono">{view.correlationId}</span>
              <CopyButton value={view.correlationId} label="correlation ID" />
            </span>
          )}
        </p>
      )}
    </Alert>
  );
}
