import { cn } from "@hookferry/ui";
import type { ReactNode } from "react";
import { formatClockTime } from "./format";

export type LiveState = "live" | "paused" | "stale" | "idle";

const dotClasses: Record<LiveState, string> = {
  live: "bg-success ring-success-tint",
  paused: "bg-neutral ring-neutral-tint",
  stale: "bg-warning ring-warning-tint",
  idle: "bg-neutral ring-neutral-tint",
};

type LiveStatusProps = {
  state: LiveState;
  /** What the state means here: "Live · refreshes every 2 s". */
  children: ReactNode;
  /** When data was last loaded successfully (epoch milliseconds); 0 before the first load. */
  updatedAt: number;
};

/**
 * Whether the data on screen is being refreshed, and from when it is. Out-of-date data is never presented as fresh:
 * after a failed refresh the time shown is still the last successful one. Not a live region: polling must not make a
 * screen reader talk every 2 seconds.
 */
export function LiveStatus({ state, children, updatedAt }: LiveStatusProps) {
  return (
    <p className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn("size-2 rounded-full ring-[3px]", dotClasses[state])}
      />
      <span>
        {state === "stale" && <b className="font-semibold text-warning">Out of date · </b>}
        {children}
        {updatedAt > 0 && (
          <>
            {" · "}
            {state === "stale" ? "last updated " : "updated "}
            <time className="tabular-nums" dateTime={new Date(updatedAt).toISOString()}>
              {formatClockTime(updatedAt)}
            </time>
          </>
        )}
      </span>
    </p>
  );
}
